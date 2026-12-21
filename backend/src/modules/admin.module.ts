import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import type { Request } from 'express';
import { DataSource, In, Repository } from 'typeorm';
import { AdminGuard, AuthModule, AuthService, readSession, SessionGuard } from './auth.module';
import { Permission } from './permission.entity';
import { Role } from './role.entity';
import { AppUser } from './user.entity';
import { UserAuditEvent } from './user-audit.entity';
import { appendUserAuditEvent } from './shared/infrastructure/append-user-audit-event';

function isEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isStrongPassword(value: string) {
  return (
    value.length >= 16 &&
    Buffer.byteLength(value) <= 72 &&
    /[a-z]/.test(value) &&
    /[A-Z]/.test(value) &&
    /[0-9]/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  );
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

class CreateUserDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(72)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  role?: string;
}

class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(72)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  role?: string;
}

class RoleDto {
  @IsString()
  @Matches(/^[a-z][a-z0-9_-]{1,39}$/)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  permissions?: string[];
}

class PermissionDto {
  @IsString()
  @Matches(/^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$/)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

@Controller('v1/admin/users')
@UseGuards(SessionGuard, AdminGuard)
class UsersController {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    private readonly auth: AuthService,
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  async list() {
    const users = await this.users.find({
      relations: { roles: true },
      order: { createdAt: 'DESC' },
    });
    return users.map(({ id, name, email, active, avatar, roles, createdAt }) => ({
      id,
      name,
      email,
      active,
      avatar,
      roles: roles.map((role) => role.name),
      createdAt,
    }));
  }

  @Post()
  async create(@Body() body: CreateUserDto, @Req() request: Request) {
    if (
      typeof body.name !== 'string' ||
      !body.name.trim() ||
      typeof body.email !== 'string' ||
      !isEmail(body.email) ||
      !body.password ||
      !isStrongPassword(body.password) ||
      body.name.trim().length > 120 ||
      (body.role !== undefined && (typeof body.role !== 'string' || body.role.length > 80))
    ) {
      throw new BadRequestException('ADMIN_INVALID_USER');
    }
    if (await this.users.exist({ where: { email: body.email.toLowerCase() } }))
      throw new BadRequestException('ADMIN_EMAIL_IN_USE');
    const role = await this.roles.findOne({ where: { name: body.role ?? 'user' } });
    if (!role) throw new BadRequestException('ADMIN_ROLE_NOT_FOUND');
    const passwordHash = await hash(body.password!, 12);
    const user = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.getRepository(AppUser).save(
        manager.getRepository(AppUser).create({
          name: body.name.trim(),
          email: body.email.toLowerCase(),
          passwordHash,
          active: true,
          roles: [role],
        }),
      );
      await appendUserAuditEvent(manager, {
        subjectUserId: saved.id,
        actorUserId: readSession(request)?.id,
        action: 'user.created',
        resourceType: 'user',
        resourceId: saved.id,
        details: { fields: ['name', 'email', 'role', 'active'] },
      });
      return saved;
    });
    await this.auth.ensureDefaultTypes(user.id);
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      active: user.active,
      roles: [role.name],
    };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: UpdateUserDto, @Req() request: Request) {
    if (!isUuid(id)) throw new BadRequestException('ADMIN_USER_ID_INVALID');
    const user = await this.users.findOne({ where: { id }, relations: { roles: true } });
    if (!user) throw new NotFoundException('ADMIN_USER_NOT_FOUND');
    const original = {
      name: user.name,
      email: user.email,
      active: user.active,
      roles: user.roles.map((role) => role.name),
    };
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120)
        throw new BadRequestException('ADMIN_INVALID_USER');
      user.name = body.name.trim();
    }
    if (body.email !== undefined) {
      if (!isEmail(body.email)) throw new BadRequestException('ADMIN_INVALID_USER');
      if (
        body.email.toLowerCase() !== user.email &&
        (await this.users.exist({ where: { email: body.email.toLowerCase() } }))
      ) {
        throw new BadRequestException('ADMIN_EMAIL_IN_USE');
      }
      user.email = body.email.toLowerCase();
    }
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') throw new BadRequestException('ADMIN_INVALID_USER');
      user.active = body.active;
    }
    if (body.password) {
      if (!isStrongPassword(body.password))
        throw new BadRequestException('ADMIN_PASSWORD_TOO_WEAK');
      user.passwordHash = await hash(body.password, 12);
    }
    if (body.role) {
      if (typeof body.role !== 'string' || body.role.length > 80)
        throw new BadRequestException('ADMIN_ROLE_NOT_FOUND');
      const role = await this.roles.findOne({ where: { name: body.role } });
      if (!role) throw new BadRequestException('ADMIN_ROLE_NOT_FOUND');
      user.roles = [role];
    }
    const changedFields = [
      ...(user.name !== original.name ? ['name'] : []),
      ...(user.email !== original.email ? ['email'] : []),
      ...(user.active !== original.active ? ['active'] : []),
      ...(body.password ? ['password'] : []),
      ...(user.roles.some((role) => !original.roles.includes(role.name)) ||
      original.roles.some((role) => !user.roles.some((next) => next.name === role))
        ? ['role']
        : []),
    ];
    const updated = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.getRepository(AppUser).save(user);
      if (changedFields.length) {
        await appendUserAuditEvent(manager, {
          subjectUserId: saved.id,
          actorUserId: readSession(request)?.id,
          action: 'user.updated',
          resourceType: 'user',
          resourceId: saved.id,
          details: { fields: changedFields },
        });
      }
      return saved;
    });
    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      active: updated.active,
      roles: updated.roles.map((role) => role.name),
    };
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() request: Request) {
    if (!isUuid(id)) throw new BadRequestException('ADMIN_USER_ID_INVALID');
    if (readSession(request)?.id === id) throw new ForbiddenException('ADMIN_CANNOT_DELETE_SELF');
    const user = await this.users.findOne({ where: { id }, relations: { roles: true } });
    if (!user) throw new NotFoundException('ADMIN_USER_NOT_FOUND');
    const deletingAdmin = user.roles.some((role) => role.name === 'admin');
    if (
      deletingAdmin &&
      (await this.users.count({ where: { active: true, roles: { name: 'admin' } } })) <= 1
    ) {
      throw new ForbiddenException('ADMIN_LAST_ADMIN');
    }
    await this.dataSource.transaction(async (manager) => {
      await appendUserAuditEvent(manager, {
        subjectUserId: user.id,
        actorUserId: readSession(request)?.id,
        action: 'user.deleted',
        resourceType: 'user',
        resourceId: user.id,
        details: { fields: ['account'] },
      });
      await manager.getRepository(AppUser).remove(user);
    });
    return { deleted: true };
  }
}

@Controller('v1/admin/roles')
@UseGuards(SessionGuard, AdminGuard)
class RolesController {
  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Permission) private readonly permissions: Repository<Permission>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
  ) {}

  @Get()
  list() {
    return this.roles.find({
      relations: { permissions: true, users: true },
      order: { name: 'ASC' },
    });
  }

  @Post()
  async create(@Body() body: RoleDto) {
    if (
      typeof body.name !== 'string' ||
      !/^[a-z][a-z0-9_-]{1,39}$/.test(body.name.trim()) ||
      (body.description !== undefined &&
        (typeof body.description !== 'string' || body.description.length > 500)) ||
      !this.validPermissionIds(body.permissions)
    ) {
      throw new BadRequestException('ADMIN_ROLE_NAME_REQUIRED');
    }
    if (await this.roles.exist({ where: { name: body.name.trim() } }))
      throw new BadRequestException('ADMIN_ROLE_EXISTS');
    const permissions = await this.permissionSelection(body.permissions ?? []);
    return this.roles.save(
      this.roles.create({
        name: body.name.trim(),
        description: body.description?.trim() ?? '',
        permissions,
      }),
    );
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: RoleDto) {
    if (!isUuid(id)) throw new BadRequestException('ADMIN_ROLE_ID_INVALID');
    const role = await this.roles.findOne({ where: { id }, relations: { permissions: true } });
    if (!role) throw new NotFoundException('ADMIN_ROLE_NOT_FOUND');
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !/^[a-z][a-z0-9_-]{1,39}$/.test(body.name.trim()))
        throw new BadRequestException('ADMIN_ROLE_NAME_INVALID');
      role.name = body.name.trim();
    }
    if (body.description !== undefined) {
      if (typeof body.description !== 'string' || body.description.length > 500)
        throw new BadRequestException('ADMIN_ROLE_DESCRIPTION_INVALID');
      role.description = body.description.trim();
    }
    if (body.permissions !== undefined) {
      if (!this.validPermissionIds(body.permissions))
        throw new BadRequestException('ADMIN_PERMISSION_NOT_FOUND');
      role.permissions = await this.permissionSelection(body.permissions);
    }
    return this.roles.save(role);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    if (!isUuid(id)) throw new BadRequestException('ADMIN_ROLE_ID_INVALID');
    const role = await this.roles.findOne({ where: { id }, relations: { users: true } });
    if (!role) throw new NotFoundException('ADMIN_ROLE_NOT_FOUND');
    if (role.name === 'admin') throw new ForbiddenException('ADMIN_ROLE_PROTECTED');
    if (role.users.length) throw new ForbiddenException('ADMIN_ROLE_ASSIGNED');
    await this.roles.remove(role);
    return { deleted: true };
  }

  private async permissionSelection(ids: string[]) {
    const permissions = ids.length ? await this.permissions.findBy({ id: In(ids) }) : [];
    if (permissions.length !== new Set(ids).size)
      throw new BadRequestException('ADMIN_PERMISSION_NOT_FOUND');
    return permissions;
  }

  private validPermissionIds(ids: unknown): ids is string[] {
    return (
      ids === undefined ||
      (Array.isArray(ids) &&
        ids.length <= 100 &&
        ids.every((id) => typeof id === 'string' && isUuid(id)))
    );
  }
}

@Controller('v1/admin/permissions')
@UseGuards(SessionGuard, AdminGuard)
class PermissionsController {
  constructor(
    @InjectRepository(Permission) private readonly permissions: Repository<Permission>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
  ) {}

  @Get()
  list() {
    return this.permissions.find({ relations: { roles: true }, order: { name: 'ASC' } });
  }

  @Post()
  async create(@Body() body: PermissionDto) {
    if (
      typeof body.name !== 'string' ||
      !/^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$/.test(body.name.trim()) ||
      (body.description !== undefined &&
        (typeof body.description !== 'string' || body.description.length > 500))
    ) {
      throw new BadRequestException('ADMIN_PERMISSION_NAME_INVALID');
    }
    if (await this.permissions.exist({ where: { name: body.name.trim() } }))
      throw new BadRequestException('ADMIN_PERMISSION_EXISTS');
    return this.permissions.save(
      this.permissions.create({
        name: body.name.trim(),
        description: body.description?.trim() ?? '',
      }),
    );
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: PermissionDto) {
    if (!isUuid(id)) throw new BadRequestException('ADMIN_PERMISSION_ID_INVALID');
    const permission = await this.permissions.findOne({ where: { id } });
    if (!permission) throw new NotFoundException('ADMIN_PERMISSION_NOT_FOUND');
    if (body.name !== undefined) {
      if (
        typeof body.name !== 'string' ||
        !/^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$/.test(body.name.trim())
      )
        throw new BadRequestException('ADMIN_PERMISSION_NAME_INVALID');
      permission.name = body.name.trim();
    }
    if (body.description !== undefined) {
      if (typeof body.description !== 'string' || body.description.length > 500)
        throw new BadRequestException('ADMIN_PERMISSION_DESCRIPTION_INVALID');
      permission.description = body.description.trim();
    }
    return this.permissions.save(permission);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    const permission = await this.permissions.findOne({
      where: { id },
      relations: { roles: true },
    });
    if (!permission) throw new NotFoundException('ADMIN_PERMISSION_NOT_FOUND');
    if (permission.roles.length) throw new ForbiddenException('ADMIN_PERMISSION_ASSIGNED');
    await this.permissions.remove(permission);
    return { deleted: true };
  }
}

@Controller('v1/admin/user-audit')
@UseGuards(SessionGuard, AdminGuard)
class UserAuditController {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(UserAuditEvent)
    private readonly auditEvents: Repository<UserAuditEvent>,
  ) {}

  @Get(':userId')
  async list(@Param('userId') userId: string) {
    if (!isUuid(userId)) throw new BadRequestException('ADMIN_USER_ID_INVALID');
    if (!(await this.users.exist({ where: { id: userId } })))
      throw new NotFoundException('ADMIN_USER_NOT_FOUND');
    const records = await this.auditEvents.find({
      where: { subjectUserId: userId },
      order: { createdAt: 'DESC', auditId: 'DESC' },
      take: 100,
    });
    return records.map((event) => ({
      id: event.auditId,
      actorUserId: event.actorUserId,
      action: event.action,
      resourceType: event.resourceType,
      resourceId: event.resourceId,
      details: event.details,
      previousHash: event.previousHash,
      eventHash: event.eventHash,
      createdAt: event.createdAt,
    }));
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([AppUser, Role, Permission, UserAuditEvent]), AuthModule],
  controllers: [UsersController, UserAuditController, RolesController, PermissionsController],
})
export class AdminModule {}
