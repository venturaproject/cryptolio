import { compare, hash } from 'bcryptjs';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import {
  Body,
  BadRequestException,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  Injectable,
  Module,
  OnModuleInit,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import type { Request, Response } from 'express';
import { DataSource, Repository } from 'typeorm';
import { AppUser } from './user.entity';
import { Permission } from './permission.entity';
import { Role } from './role.entity';
import { OperationType } from './operation-type.entity';
import { appendUserAuditEvent } from './shared/infrastructure/append-user-audit-event';

const COOKIE_NAME = 'crypto_session';
const SESSION_COOKIE = process.env.COOKIE_SECURE === 'true' ? '__Host-crypto_session' : COOKIE_NAME;
const SESSION_SECONDS = 60 * 60 * 8;
const REMEMBERED_SESSION_SECONDS = 60 * 60 * 24;
const DUMMY_PASSWORD_HASH = '$2a$12$TYmmg2RBCjc7HJZU2z1Hv.DgBV30UinuGE/GaIUISlKZj82D7roYa';
const MFA_COOKIE = 'crypto_mfa_pending';

function mfaKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET must be configured');
  return createHmac('sha256', secret).update('cryptolio:mfa-encryption:v1').digest();
}

function encryptMfaSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', mfaKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`;
}

function decryptMfaSecret(value: string) {
  const [iv, tag, ciphertext] = value.split('.');
  const decipher = createDecipheriv('aes-256-gcm', mfaKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

function base32Decode(value: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of value.replace(/=+$/g, '').toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error('Invalid TOTP secret');
    bits += index.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function verifyTotp(secret: string, supplied: string) {
  if (!/^\d{6}$/.test(supplied)) return false;
  const key = base32Decode(secret);
  const counter = Math.floor(Date.now() / 30_000);
  for (let drift = -1; drift <= 1; drift++) {
    const message = Buffer.alloc(8);
    message.writeBigUInt64BE(BigInt(counter + drift));
    const digest = createHmac('sha1', key).update(message).digest();
    const offset = digest[digest.length - 1] & 0x0f;
    const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
    if (timingSafeEqual(Buffer.from(String(value).padStart(6, '0')), Buffer.from(supplied)))
      return true;
  }
  return false;
}

function newTotpSecret() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bytes = randomBytes(20);
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  let encoded = '';
  for (let i = 0; i < bits.length; i += 5)
    encoded += alphabet[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return encoded;
}
const DEFAULT_PERMISSIONS = [
  ['users.read', 'Can view user accounts'],
  ['users.create', 'Can create user accounts'],
  ['users.update', 'Can update user accounts'],
  ['users.delete', 'Can delete user accounts'],
  ['roles.read', 'Can view roles'],
  ['roles.manage', 'Can manage roles and role permissions'],
  ['permissions.read', 'Can view permissions'],
  ['permissions.manage', 'Can manage permissions'],
  ['operations.read', 'Can view portfolio transactions'],
  ['operations.create', 'Can create portfolio transactions'],
  ['operations.delete', 'Can delete portfolio transactions'],
  ['settings.manage', 'Can manage personal preferences'],
];

class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;

  @IsOptional()
  @IsBoolean()
  remember?: boolean;
}

class MfaCodeDto {
  @IsString()
  @MaxLength(6)
  code!: string;
}

class MfaSettingDto extends MfaCodeDto {
  @IsBoolean()
  enabled!: boolean;
}

class UpdateAvatarDto {
  @IsOptional()
  @IsString()
  @MaxLength(350_000)
  avatar!: string | null;
}

class UpdateCurrencyDto {
  @IsIn(['EUR', 'USD'])
  currency!: 'EUR' | 'USD';
}

const MAX_AVATAR_BYTES = 256 * 1024;
const AVATAR_DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

function isValidAvatar(value: string) {
  const match = AVATAR_DATA_URL.exec(value);
  if (!match) return false;
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length === 0 || bytes.length > MAX_AVATAR_BYTES) return false;
  if (bytes.toString('base64') !== match[2]) return false;
  if (match[1] === 'jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (match[1] === 'png')
    return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
}

export type SessionData = {
  id: string;
  email: string;
  roles: string[];
  exp: number;
  ver: number;
};

function signature(value: string) {
  const secret =
    process.env.AUTH_SECRET ??
    (process.env.NODE_ENV === 'production' ? '' : 'local-only-change-this-secret');
  if (!secret) throw new Error('AUTH_SECRET must be configured');
  return createHmac('sha256', secret).update(value).digest('hex');
}

function cookieValue(request: Request) {
  const raw = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return raw?.slice(SESSION_COOKIE.length + 1);
}

export function readSession(request: Request): SessionData | null {
  const trusted = (request as Request & { authSession?: SessionData }).authSession;
  if (trusted) return trusted;
  const token = cookieValue(request);
  if (!token) return null;
  const [payload, suppliedSignature, extra] = token.split('.');
  if (!payload || !suppliedSignature || extra !== undefined) return null;
  const expected = signature(payload);
  const left = Buffer.from(expected),
    right = Buffer.from(suppliedSignature);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as SessionData;
    return typeof data.id === 'string' &&
      Number.isFinite(data.exp) &&
      data.exp > Date.now() &&
      Number.isFinite(data.ver) &&
      Array.isArray(data.roles)
      ? data
      : null;
  } catch {
    return null;
  }
}

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Permission) private readonly permissions: Repository<Permission>,
    @InjectRepository(OperationType) private readonly operationTypes: Repository<OperationType>,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    await this.permissions.upsert(
      DEFAULT_PERMISSIONS.map(([name, description]) => ({ name, description })),
      ['name'],
    );

    let adminRole = await this.roles.findOne({
      where: { name: 'admin' },
      relations: { permissions: true },
    });
    const allPermissions = await this.permissions.find();
    if (!adminRole) {
      adminRole = await this.roles.save(
        this.roles.create({
          name: 'admin',
          description: 'Full access to the application',
          permissions: allPermissions,
        }),
      );
    } else if (adminRole.permissions.length !== allPermissions.length) {
      adminRole.permissions = allPermissions;
      adminRole = await this.roles.save(adminRole);
    }

    const email = (process.env.AUTH_EMAIL ?? 'demo@cryptolio.local').toLowerCase();
    let admin = await this.users.findOne({ where: { email }, relations: { roles: true } });
    if (!admin) {
      admin = this.users.create({
        name: process.env.AUTH_NAME ?? 'Admin',
        email,
        passwordHash: await hash(process.env.AUTH_PASSWORD ?? 'dogecoin123', 12),
        active: true,
        roles: [adminRole],
      });
      await this.users.save(admin);
    } else if (!admin.roles.some((role) => role.name === 'admin')) {
      admin.roles = [...admin.roles, adminRole];
      await this.users.save(admin);
    }
    const users = await this.users.find({ select: { id: true } });
    await Promise.all(users.map((user) => this.ensureDefaultTypes(user.id)));
    await this.ensureLegacyDefaultTypes();
    delete process.env.AUTH_PASSWORD;
    delete process.env.AUTH_EMAIL;
    delete process.env.AUTH_NAME;
  }

  async ensureDefaultTypes(ownerId: string) {
    await Promise.all(
      (
        [
          ['BUY', 'Compra', '#16a34a'],
          ['SELL', 'Venta', '#dc2626'],
        ] as const
      ).map(async ([effect, name, color]) => {
        const existing = await this.operationTypes.findOne({
          where: { ownerId, effect, isDefault: true },
        });
        if (!existing) {
          await this.operationTypes.save(
            this.operationTypes.create({
              code: randomBytes(5).toString('hex'),
              ownerId,
              name,
              effect,
              color,
              isDefault: true,
            }),
          );
        } else if (!existing.color) {
          existing.color = color;
          await this.operationTypes.save(existing);
        }
      }),
    );
  }

  private async ensureLegacyDefaultTypes() {
    await Promise.all(
      (
        [
          ['BUY', 'Compra', '#16a34a'],
          ['SELL', 'Venta', '#dc2626'],
        ] as const
      ).map(async ([effect, name, color]) => {
        if (!(await this.operationTypes.findOne({ where: { code: effect } }))) {
          await this.operationTypes.save(
            this.operationTypes.create({
              code: effect,
              ownerId: null,
              name,
              effect,
              color,
              isDefault: true,
            }),
          );
        }
      }),
    );
  }

  async login(email: string, password: string, remember: boolean, response: Response) {
    if (
      typeof email !== 'string' ||
      email.length > 254 ||
      typeof password !== 'string' ||
      password.length === 0 ||
      Buffer.byteLength(password) > 72
    ) {
      await compare('invalid-password-placeholder', DUMMY_PASSWORD_HASH);
      throw new UnauthorizedException('AUTH_INVALID_CREDENTIALS');
    }
    const user = email
      ? await this.users.findOne({
          where: { email: email.toLowerCase(), active: true },
          relations: { roles: true },
          select: { id: true, name: true, email: true, active: true },
        })
      : null;
    const userWithPassword = user
      ? await this.users
          .createQueryBuilder('user')
          .addSelect('user.passwordHash')
          .addSelect('user.mfaSecret')
          .leftJoinAndSelect('user.roles', 'role')
          .where('user.id = :id', { id: user.id })
          .getOne()
      : null;
    const passwordMatches = await compare(
      password,
      userWithPassword?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!userWithPassword || !passwordMatches) {
      throw new UnauthorizedException('AUTH_INVALID_CREDENTIALS');
    }
    if (userWithPassword.mfaEnabled) {
      const pending = Buffer.from(
        JSON.stringify({
          id: userWithPassword.id,
          exp: Date.now() + 10 * 60_000,
          remember,
        }),
      ).toString('base64url');
      response.setHeader(
        'Set-Cookie',
        `${MFA_COOKIE}=${pending}.${signature(pending)}; Path=/api/v1/auth; HttpOnly; SameSite=Strict; Max-Age=600${process.env.COOKIE_SECURE === 'true' ? '; Secure' : ''}`,
      );
      return {
        mfaRequired: userWithPassword.mfaConfigured,
        mfaSetupRequired: !userWithPassword.mfaConfigured,
      };
    }
    await this.ensureDefaultTypes(userWithPassword.id);
    await this.dataSource.transaction((manager) =>
      appendUserAuditEvent(manager, {
        subjectUserId: userWithPassword.id,
        actorUserId: userWithPassword.id,
        action: 'auth.login.succeeded',
        resourceType: 'session',
        details: { mfa: false },
      }),
    );
    const maxAge = remember ? REMEMBERED_SESSION_SECONDS : SESSION_SECONDS;
    const payload = Buffer.from(
      JSON.stringify({
        id: userWithPassword.id,
        email: userWithPassword.email,
        roles: userWithPassword.roles.map((role) => role.name),
        exp: Date.now() + maxAge * 1000,
        ver: userWithPassword.updatedAt.getTime(),
      }),
    ).toString('base64url');
    const persistence = remember ? `; Max-Age=${maxAge}` : '';
    response.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${payload}.${signature(payload)}; Path=/; HttpOnly; SameSite=Strict${persistence}${process.env.COOKIE_SECURE === 'true' ? '; Secure' : ''}`,
    );
    return { user: this.publicUser(userWithPassword) };
  }

  private pendingUser(request: Request) {
    const raw = request.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${MFA_COOKIE}=`))
      ?.slice(MFA_COOKIE.length + 1);
    if (!raw) throw new UnauthorizedException();
    const [payload, supplied, extra] = raw.split('.');
    if (!payload || !supplied || extra !== undefined) throw new UnauthorizedException();
    const expected = signature(payload);
    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
    )
      throw new UnauthorizedException();
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
      id: string;
      exp: number;
      remember: boolean;
    };
    if (typeof data.id !== 'string' || data.exp <= Date.now())
      throw new UnauthorizedException('AUTH_MFA_CHALLENGE_EXPIRED');
    return data;
  }

  async beginMfa(request: Request) {
    const pending = this.pendingUser(request);
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.mfaSecret')
      .where('user.id = :id AND user.active = true', { id: pending.id })
      .getOne();
    if (!user) throw new UnauthorizedException();
    const secret = user.mfaSecret ? decryptMfaSecret(user.mfaSecret) : newTotpSecret();
    if (!user.mfaSecret) {
      user.mfaSecret = encryptMfaSecret(secret);
      await this.users.save(user);
    }
    const label = encodeURIComponent(`Cryptolio:${user.email}`);
    return {
      secret,
      otpauthUri: `otpauth://totp/${label}?secret=${secret}&issuer=Cryptolio&algorithm=SHA1&digits=6&period=30`,
    };
  }

  async beginMfaForSession(request: Request) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.mfaSecret')
      .where('user.id = :id AND user.active = true', { id: session.id })
      .getOne();
    if (!user) throw new UnauthorizedException();
    const secret = user.mfaSecret ? decryptMfaSecret(user.mfaSecret) : newTotpSecret();
    if (!user.mfaSecret) {
      user.mfaSecret = encryptMfaSecret(secret);
      await this.users.save(user);
    }
    const label = encodeURIComponent(`Cryptolio:${user.email}`);
    return {
      secret,
      otpauthUri: `otpauth://totp/${label}?secret=${secret}&issuer=Cryptolio&algorithm=SHA1&digits=6&period=30`,
    };
  }

  async completeMfa(request: Request, code: string, response: Response) {
    const pending = this.pendingUser(request);
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.mfaSecret')
      .leftJoinAndSelect('user.roles', 'role')
      .where('user.id = :id AND user.active = true', { id: pending.id })
      .getOne();
    if (!user?.mfaSecret || !verifyTotp(decryptMfaSecret(user.mfaSecret), code))
      throw new UnauthorizedException('AUTH_MFA_INVALID');
    user.mfaEnabled = true;
    user.mfaConfigured = true;
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(AppUser).save(user);
      await appendUserAuditEvent(manager, {
        subjectUserId: user.id,
        actorUserId: user.id,
        action: 'auth.login.succeeded',
        resourceType: 'session',
        details: { mfa: true },
      });
    });
    response.setHeader(
      'Set-Cookie',
      `${MFA_COOKIE}=; Path=/api/v1/auth; HttpOnly; SameSite=Strict; Max-Age=0${process.env.COOKIE_SECURE === 'true' ? '; Secure' : ''}`,
    );
    await this.setCookieForUser(user, response, pending.remember);
    return { user: this.publicUser(user) };
  }

  async mfaStatus(userId: string) {
    const user = await this.users.findOne({
      where: { id: userId },
      select: { id: true, mfaEnabled: true },
    });
    if (!user) throw new UnauthorizedException();
    return { enabled: user.mfaEnabled };
  }

  async changeMfa(userId: string, enabled: boolean, code: string) {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.mfaSecret')
      .leftJoinAndSelect('user.roles', 'role')
      .where('user.id = :id AND user.active = true', { id: userId })
      .getOne();
    if (!user) throw new UnauthorizedException();
    if (!user.mfaSecret || !verifyTotp(decryptMfaSecret(user.mfaSecret), code))
      throw new UnauthorizedException('AUTH_MFA_INVALID');
    user.mfaEnabled = enabled;
    user.mfaConfigured = enabled;
    if (!enabled) user.mfaSecret = null;
    await this.users.save(user);
    return user;
  }

  async current(request: Request) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    const user = await this.users.findOne({
      where: { id: session.id, active: true },
      relations: { roles: true },
    });
    if (!user || session.ver !== user.updatedAt.getTime()) throw new UnauthorizedException();
    return this.publicUser(user);
  }

  async updateAvatar(userId: string, avatar: string | null) {
    if (avatar !== null && (typeof avatar !== 'string' || !isValidAvatar(avatar)))
      throw new BadRequestException('AUTH_AVATAR_INVALID');
    const updated = (await this.users.query(
      'UPDATE app_users SET avatar = $1 WHERE id = $2 AND active = true RETURNING id',
      [avatar, userId],
    )) as { id: string }[];
    if (updated.length === 0) throw new UnauthorizedException();
    return { avatar };
  }

  async updateCurrency(userId: string, currency: 'EUR' | 'USD') {
    const updated = (await this.users.query(
      'UPDATE app_users SET currency = $1 WHERE id = $2 AND active = true RETURNING currency',
      [currency, userId],
    )) as { currency: 'EUR' | 'USD' }[];
    if (updated.length === 0) throw new UnauthorizedException();
    return { currency: updated[0].currency };
  }

  publicUser(user: AppUser) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      active: user.active,
      avatar: user.avatar ?? null,
      currency: user.currency ?? 'EUR',
      roles: user.roles?.map((role) => role.name) ?? [],
      mfaEnabled: user.mfaEnabled,
    };
  }

  async setCookieForUser(user: AppUser, response: Response, remember = false) {
    const maxAge = remember ? REMEMBERED_SESSION_SECONDS : SESSION_SECONDS;
    const payload = Buffer.from(
      JSON.stringify({
        id: user.id,
        email: user.email,
        roles: user.roles.map((role) => role.name),
        exp: Date.now() + maxAge * 1000,
        ver: user.updatedAt.getTime(),
      }),
    ).toString('base64url');
    response.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${payload}.${signature(payload)}; Path=/; HttpOnly; SameSite=Strict${remember ? `; Max-Age=${maxAge}` : ''}${process.env.COOKIE_SECURE === 'true' ? '; Secure' : ''}`,
    );
  }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@InjectRepository(AppUser) private readonly users: Repository<AppUser>) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const session = readSignedSession(request);
    if (!session) throw new UnauthorizedException();
    const user = await this.users.findOne({
      where: { id: session.id, active: true },
      relations: { roles: true },
    });
    if (!user || session.ver !== user.updatedAt.getTime()) throw new UnauthorizedException();
    (request as Request & { authSession?: SessionData }).authSession = {
      ...session,
      email: user.email,
      roles: user.roles.map((role) => role.name),
    };
    return true;
  }
}

function readSignedSession(request: Request): SessionData | null {
  const trusted = (request as Request & { authSession?: SessionData }).authSession;
  if (trusted) return trusted;
  const token = cookieValue(request);
  if (!token) return null;
  const [payload, suppliedSignature, extra] = token.split('.');
  if (!payload || !suppliedSignature || extra !== undefined) return null;
  const expected = signature(payload);
  const left = Buffer.from(expected);
  const right = Buffer.from(suppliedSignature);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as SessionData;
    return typeof data.id === 'string' &&
      Number.isFinite(data.exp) &&
      data.exp > Date.now() &&
      Number.isFinite(data.ver) &&
      Array.isArray(data.roles)
      ? data
      : null;
  } catch {
    return null;
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const session = readSession(context.switchToHttp().getRequest<Request>());
    if (!session) throw new UnauthorizedException();
    if (!session.roles.includes('admin')) throw new UnauthorizedException('AUTH_ADMIN_REQUIRED');
    return true;
  }
}

@Controller('v1/auth')
class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) response: Response) {
    return this.auth.login(body.email, body.password, body.remember === true, response);
  }

  @Post('mfa/setup')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  setupMfa(@Req() request: Request) {
    return this.auth.beginMfa(request);
  }

  @Post('mfa/verify')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  verifyMfa(
    @Req() request: Request,
    @Body() body: MfaCodeDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.auth.completeMfa(request, body.code, response);
  }

  @Post('mfa/session-setup')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  setupMfaForSession(@Req() request: Request) {
    return this.auth.beginMfaForSession(request);
  }

  @Post('mfa/setting')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async changeMfa(
    @Req() request: Request,
    @Body() body: MfaSettingDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    const user = await this.auth.changeMfa(session.id, body.enabled, body.code);
    await this.auth.setCookieForUser(user, response);
    return { enabled: user.mfaEnabled };
  }

  @Get('mfa/status')
  @UseGuards(SessionGuard)
  mfaStatus(@Req() request: Request) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    return this.auth.mfaStatus(session.id);
  }

  @Post('logout')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseGuards(SessionGuard)
  logout(@Res({ passthrough: true }) response: Response) {
    response.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${process.env.COOKIE_SECURE === 'true' ? '; Secure' : ''}`,
    );
    return { ok: true };
  }

  @Get('me')
  async me(@Req() request: Request) {
    return { user: await this.auth.current(request) };
  }

  @Patch('me/avatar')
  @UseGuards(SessionGuard)
  updateAvatar(@Req() request: Request, @Body() body: UpdateAvatarDto) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    return this.auth.updateAvatar(session.id, body.avatar);
  }

  @Patch('me/currency')
  @UseGuards(SessionGuard)
  updateCurrency(@Req() request: Request, @Body() body: UpdateCurrencyDto) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    return this.auth.updateCurrency(session.id, body.currency);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([AppUser, Role, Permission, OperationType])],
  controllers: [AuthController],
  providers: [AuthService, SessionGuard, AdminGuard],
  exports: [AuthService, SessionGuard, AdminGuard, TypeOrmModule],
})
export class AuthModule {}
