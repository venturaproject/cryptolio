import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { ApiClient, ApiClientToken } from './api-client.entity';
import { API_SCOPES } from './api-access.dto';
import { AppUser } from '../user.entity';

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const safeEqual = (left: string, right: string) => {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
};

@Injectable()
export class ApiAccessService {
  constructor(
    @InjectRepository(ApiClient) private readonly clients: Repository<ApiClient>,
    @InjectRepository(ApiClientToken) private readonly tokens: Repository<ApiClientToken>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    private readonly dataSource: DataSource,
  ) {}

  async list(ownerId: string) {
    const clients = await this.clients.find({
      where: { ownerId },
      order: { createdAt: 'DESC' },
    });
    return clients.map(({ id, name, clientId, scopes, active, lastUsedAt, createdAt }) => ({
      id,
      name,
      clientId,
      scopes,
      active,
      lastUsedAt,
      createdAt,
    }));
  }

  async listAll() {
    const clients = await this.clients.find({ order: { createdAt: 'DESC' } });
    if (clients.length === 0) return [];
    const owners = await this.users.find({
      where: clients.map(({ ownerId }) => ({ id: ownerId })),
      select: ['id', 'name', 'email', 'avatar'],
    });
    const ownerById = new Map(owners.map((owner) => [owner.id, owner]));
    return clients.map(
      ({ id, ownerId, name, clientId, scopes, active, lastUsedAt, createdAt }) => ({
        id,
        ownerId,
        owner: ownerById.get(ownerId) ?? null,
        name,
        clientId,
        scopes,
        active,
        lastUsedAt,
        createdAt,
      }),
    );
  }

  async create(ownerId: string, inputName: string, scopes: string[]) {
    const name = inputName.trim();
    const normalizedScopes = [...new Set(scopes)];
    if (
      !name ||
      name.length > 100 ||
      !normalizedScopes.length ||
      normalizedScopes.some((scope) => !(API_SCOPES as readonly string[]).includes(scope))
    ) {
      throw new BadRequestException('API_CLIENT_INPUT_INVALID');
    }
    const owner = await this.users.findOne({
      where: { id: ownerId, active: true },
      select: ['id'],
    });
    if (!owner) throw new BadRequestException('API_CLIENT_OWNER_INVALID');
    const clientId = `cli_${randomBytes(16).toString('hex')}`;
    const secret = randomBytes(32).toString('base64url');
    const client = this.clients.create({
      ownerId,
      name,
      clientId,
      secretHash: hash(secret),
      scopes: normalizedScopes,
      active: true,
    });
    const saved = await this.clients.save(client);
    return {
      client: {
        id: saved.id,
        name: saved.name,
        clientId: saved.clientId,
        scopes: saved.scopes,
        active: saved.active,
        createdAt: saved.createdAt,
      },
      secret,
    };
  }

  async revoke(ownerId: string | null, id: string) {
    const client = await this.clients.findOne({
      where: ownerId ? { id, ownerId } : { id },
    });
    if (!client) throw new NotFoundException('API_CLIENT_NOT_FOUND');
    client.active = false;
    await this.clients.save(client);
    await this.tokens.delete({ clientId: client.clientId });
    return { revoked: true };
  }

  async issue(clientId: string, clientSecret: string) {
    const client = await this.clients.findOne({
      where: { clientId, active: true },
      select: ['id', 'ownerId', 'name', 'clientId', 'secretHash', 'scopes', 'active'],
    });
    if (!client || !safeEqual(client.secretHash, hash(clientSecret)))
      throw new UnauthorizedException('INVALID_CLIENT_CREDENTIALS');
    const owner = await this.users.findOne({
      where: { id: client.ownerId, active: true },
      select: ['id'],
    });
    if (!owner) throw new UnauthorizedException('INVALID_CLIENT_CREDENTIALS');
    const pair = this.createPair(client.clientId, client.scopes);
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(ApiClientToken, { clientId: client.clientId });
      await manager.save(ApiClientToken, pair.record);
      await manager.update(ApiClient, { id: client.id }, { lastUsedAt: new Date() });
    });
    return pair.response;
  }

  async refresh(refreshToken: string) {
    const tokenHash = hash(refreshToken);
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ApiClientToken);
      const existing = await repo.findOne({
        where: { refreshTokenHash: tokenHash },
        lock: { mode: 'pessimistic_write' },
        select: [
          'id',
          'clientId',
          'refreshTokenHash',
          'scopes',
          'accessExpiresAt',
          'refreshExpiresAt',
        ],
      });
      if (!existing || existing.refreshExpiresAt <= new Date())
        throw new UnauthorizedException('INVALID_REFRESH_TOKEN');
      const client = await manager.getRepository(ApiClient).findOne({
        where: { clientId: existing.clientId, active: true },
      });
      if (!client) throw new UnauthorizedException('INVALID_REFRESH_TOKEN');
      const owner = await manager.getRepository(AppUser).findOne({
        where: { id: client.ownerId, active: true },
        select: ['id'],
      });
      if (!owner) throw new UnauthorizedException('INVALID_REFRESH_TOKEN');
      await repo.delete({ id: existing.id });
      const pair = this.createPair(client.clientId, existing.scopes, existing.refreshExpiresAt);
      await repo.save(pair.record);
      await manager.update(ApiClient, { id: client.id }, { lastUsedAt: new Date() });
      return pair.response;
    });
  }

  async revokeToken(clientId: string) {
    await this.tokens.delete({ clientId });
    return { revoked: true };
  }

  async authenticate(accessToken: string) {
    const token = await this.tokens.findOne({
      where: { accessTokenHash: hash(accessToken) },
      select: ['id', 'clientId', 'scopes', 'accessExpiresAt'],
    });
    if (!token || token.accessExpiresAt <= new Date()) throw new UnauthorizedException();
    const client = await this.clients.findOne({
      where: { clientId: token.clientId, active: true },
      select: ['id', 'ownerId', 'clientId', 'active'],
    });
    if (!client) throw new UnauthorizedException();
    const owner = await this.users.findOne({
      where: { id: client.ownerId, active: true },
      select: ['id'],
    });
    if (!owner) throw new UnauthorizedException();
    void this.clients.update({ id: client.id }, { lastUsedAt: new Date() }).catch(() => undefined);
    return { clientId: client.clientId, ownerId: client.ownerId, scopes: token.scopes };
  }

  private createPair(clientId: string, scopes: string[], refreshExpiresAt?: Date) {
    const accessToken = randomBytes(40).toString('base64url');
    const refreshToken = randomBytes(40).toString('base64url');
    const record = this.tokens.create({
      id: randomUUID(),
      clientId,
      accessTokenHash: hash(accessToken),
      refreshTokenHash: hash(refreshToken),
      scopes,
      accessExpiresAt: new Date(Date.now() + ACCESS_TTL_SECONDS * 1000),
      refreshExpiresAt: refreshExpiresAt ?? new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
    });
    return {
      record,
      response: {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresIn: ACCESS_TTL_SECONDS,
        scopes,
      },
    };
  }
}
