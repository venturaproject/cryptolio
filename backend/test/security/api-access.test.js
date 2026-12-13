const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const { ApiAccessService } = require('../../dist/modules/api-access/api-access.service');
const { ApiClient, ApiClientToken } = require('../../dist/modules/api-access/api-client.entity');
const { AppUser } = require('../../dist/modules/user.entity');
const { requireScope } = require('../../dist/modules/api-access/api-client-auth.guard');
const { ForbiddenException } = require('@nestjs/common');

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

function harness() {
  const clients = [];
  const tokens = [];
  const clientRepository = {
    create: (record) => ({ id: 'integration-uuid', ...record }),
    save: async (record) => {
      clients.push(record);
      return record;
    },
    findOne: async ({ where }) =>
      clients.find(
        (client) =>
          (!where.id || client.id === where.id) &&
          (!where.ownerId || client.ownerId === where.ownerId) &&
          (!where.clientId || client.clientId === where.clientId) &&
          (where.active === undefined || client.active === where.active),
      ) ?? null,
    find: async ({ where } = {}) =>
      clients.filter((client) =>
        Array.isArray(where)
          ? where.some((constraint) => constraint.id === client.ownerId)
          : !where?.ownerId || where.ownerId === client.ownerId,
      ),
    update: async () => undefined,
  };
  const tokenRepository = {
    create: (record) => record,
    findOne: async ({ where }) =>
      tokens.find(
        (token) =>
          (!where.accessTokenHash || token.accessTokenHash === where.accessTokenHash) &&
          (!where.refreshTokenHash || token.refreshTokenHash === where.refreshTokenHash),
      ) ?? null,
    save: async (record) => {
      tokens.push(record);
      return record;
    },
    delete: async ({ clientId, id }) => {
      for (let index = tokens.length - 1; index >= 0; index -= 1)
        if ((clientId && tokens[index].clientId === clientId) || (id && tokens[index].id === id))
          tokens.splice(index, 1);
    },
  };
  const users = { findOne: async ({ where }) => ({ id: where.id }) };
  const dataSource = {
    transaction: async (callback) =>
      callback({
        delete: (_entity, criteria) => tokenRepository.delete(criteria),
        save: (_entity, token) => tokenRepository.save(token),
        update: async () => undefined,
        getRepository: (entity) =>
          entity === ApiClientToken
            ? tokenRepository
            : entity === ApiClient
              ? clientRepository
              : users,
      }),
  };
  return {
    service: new ApiAccessService(clientRepository, tokenRepository, users, dataSource),
    clients,
    tokens,
  };
}

test('integration secret is returned once and only its hash is persisted', async () => {
  const { service, clients } = harness();
  const created = await service.create('owner-a', 'ERP', ['portfolio:read']);

  assert.match(created.secret, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(clients[0].secretHash, sha256(created.secret));
  assert.equal(JSON.stringify(created.client).includes(created.secret), false);
  assert.equal((await service.list('owner-b')).length, 0);
});

test('issued bearer token resolves only to the integration owner and its scopes', async () => {
  const { service, clients, tokens } = harness();
  const created = await service.create('owner-a', 'ERP', ['portfolio:read']);

  const issued = await service.issue(created.client.clientId, created.secret);
  assert.equal(issued.tokenType, 'Bearer');
  assert.equal(issued.expiresIn, 900);
  assert.equal(tokens[0].accessTokenHash, sha256(issued.accessToken));

  const principal = await service.authenticate(issued.accessToken);
  assert.deepEqual(principal, {
    clientId: created.client.clientId,
    ownerId: 'owner-a',
    scopes: ['portfolio:read'],
  });
  assert.equal(clients[0].ownerId, 'owner-a');
});

test('integration revoke removes its tokens and prevents further authentication', async () => {
  const { service, tokens } = harness();
  const created = await service.create('owner-a', 'ERP', ['operations:read']);
  const issued = await service.issue(created.client.clientId, created.secret);
  await service.revoke('owner-a', created.client.id);

  assert.equal(tokens.length, 0);
  await assert.rejects(service.authenticate(issued.accessToken));
});

test('one user cannot revoke another owner’s integration', async () => {
  const { service, clients } = harness();
  const created = await service.create('owner-a', 'ERP', ['operations:read']);

  await assert.rejects(service.revoke('owner-b', created.client.id));
  assert.equal(clients[0].active, true);
});

test('refresh rotates the token pair and rejects replay of the previous refresh token', async () => {
  const { service, tokens } = harness();
  const created = await service.create('owner-a', 'ERP', ['operations:read']);
  const issued = await service.issue(created.client.clientId, created.secret);
  const originalRefreshExpiry = tokens[0].refreshExpiresAt;

  const refreshed = await service.refresh(issued.refreshToken);
  assert.notEqual(refreshed.accessToken, issued.accessToken);
  assert.notEqual(refreshed.refreshToken, issued.refreshToken);
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0].refreshTokenHash, sha256(refreshed.refreshToken));
  assert.equal(tokens[0].refreshExpiresAt, originalRefreshExpiry);
  await assert.rejects(service.refresh(issued.refreshToken));
});

test('scope checks reject capabilities not granted to the integration', () => {
  requireScope(
    { clientId: 'cli-x', ownerId: 'owner-a', scopes: ['portfolio:read'] },
    'portfolio:read',
  );
  assert.throws(
    () =>
      requireScope(
        { clientId: 'cli-x', ownerId: 'owner-a', scopes: ['portfolio:read'] },
        'operations:write',
      ),
    ForbiddenException,
  );
});
