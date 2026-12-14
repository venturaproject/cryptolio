import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { CqrsModule, QueryBus } from '@nestjs/cqrs';
import { Throttle } from '@nestjs/throttler';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import type { Request, Response } from 'express';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { AppUser } from '../user.entity';
import { readSession } from '../auth.module';
import { CurrencyModule } from '../currency/currency.module';
import { CurrencyPresentationService } from '../currency/currency-presentation.service';
import { GetAssetCatalogQuery } from '../prices/application/queries/get-asset-catalog.query';
import { GetAssetQuotesQuery } from '../prices/application/queries/get-asset-quotes.query';
import { ListOperationsQuery } from '../operations/application/operations.messages';
import { McpOAuthAuthorization, McpOAuthClient, McpOAuthToken } from './mcp-oauth.entity';

const SCOPES = ['operations:read', 'assets:read'] as const;
const ACCESS_TTL_SECONDS = 10 * 60;
const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const safeEqual = (left: string, right: string) => {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
};
const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

type OAuthPrincipal = { userId: string; clientId: string; scopes: string[] };

@Injectable()
export class McpOAuthService {
  constructor(
    @InjectRepository(McpOAuthClient) private readonly clients: Repository<McpOAuthClient>,
    @InjectRepository(McpOAuthAuthorization)
    private readonly authorizations: Repository<McpOAuthAuthorization>,
    @InjectRepository(McpOAuthToken) private readonly tokens: Repository<McpOAuthToken>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    private readonly dataSource: DataSource,
  ) {}

  issuer(request: Request) {
    const configured = process.env.MCP_PUBLIC_URL?.trim();
    if (configured) return new URL(configured).origin;
    if (process.env.NODE_ENV === 'production')
      throw new Error('MCP_PUBLIC_URL must be configured in production');
    return `${request.protocol}://${request.get('host')}`;
  }

  async register(input: Record<string, unknown>) {
    const name =
      typeof input.client_name === 'string' && input.client_name.trim()
        ? input.client_name.trim().slice(0, 120)
        : 'MCP client';
    const redirectUris = input.redirect_uris;
    if (
      input.token_endpoint_auth_method !== undefined &&
      input.token_endpoint_auth_method !== 'none'
    )
      throw new OAuthError('invalid_client_metadata');
    if (
      input.grant_types !== undefined &&
      (!Array.isArray(input.grant_types) ||
        input.grant_types.some(
          (grant) => grant !== 'authorization_code' && grant !== 'refresh_token',
        ))
    )
      throw new OAuthError('invalid_client_metadata');
    if (
      input.response_types !== undefined &&
      (!Array.isArray(input.response_types) || input.response_types.some((type) => type !== 'code'))
    )
      throw new OAuthError('invalid_client_metadata');
    if (
      !Array.isArray(redirectUris) ||
      redirectUris.length === 0 ||
      redirectUris.length > 10 ||
      redirectUris.some((uri) => typeof uri !== 'string' || !this.validRedirectUri(uri))
    )
      throw new OAuthError('invalid_redirect_uri');

    const clientId = `mcp_${randomToken(24)}`;
    await this.clients.save(
      this.clients.create({ clientId, clientName: name, redirectUris: redirectUris as string[] }),
    );
    return {
      client_id: clientId,
      client_name: name,
      redirect_uris: redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    };
  }

  async prepareAuthorization(request: Request, query: Record<string, unknown>) {
    const clientId = query.client_id;
    const redirectUri = query.redirect_uri;
    const state = query.state;
    const challenge = query.code_challenge;
    if (
      query.response_type !== 'code' ||
      typeof clientId !== 'string' ||
      typeof redirectUri !== 'string' ||
      typeof state !== 'string' ||
      state.length < 1 ||
      state.length > 512 ||
      typeof challenge !== 'string' ||
      !/^[A-Za-z0-9_-]{43,128}$/.test(challenge) ||
      query.code_challenge_method !== 'S256'
    )
      throw new OAuthError('invalid_request');

    const client = await this.clients.findOne({ where: { clientId } });
    if (!client || !client.redirectUris.includes(redirectUri))
      throw new OAuthError('invalid_client');
    const issuer = this.issuer(request);
    const resource = query.resource;
    if (resource !== undefined && resource !== `${issuer}/api/mcp`)
      throw new OAuthError('invalid_target');
    const scopes = this.parseScopes(query.scope);
    return { client, clientId, redirectUri, state, challenge, scopes };
  }

  parseScopes(value: unknown): string[] {
    if (value === undefined || value === '') return [...SCOPES];
    if (typeof value !== 'string') throw new OAuthError('invalid_scope');
    const scopes = [...new Set(value.split(/\s+/).filter(Boolean))];
    if (!scopes.length || scopes.some((scope) => !(SCOPES as readonly string[]).includes(scope)))
      throw new OAuthError('invalid_scope');
    return scopes;
  }

  validRedirectUri(value: string) {
    try {
      const url = new URL(value);
      if (url.username || url.password || url.hash) return false;
      if (url.protocol === 'https:') return true;
      return (
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
        url.port.length > 0
      );
    } catch {
      return false;
    }
  }

  async userForRequest(request: Request) {
    const session = readSession(request);
    if (!session) return null;
    const user = await this.users.findOne({
      where: { id: session.id, active: true },
      select: { id: true, email: true, updatedAt: true },
    });
    if (!user || session.ver !== user.updatedAt.getTime()) return null;
    return user;
  }

  async createPending(
    clientId: string,
    userId: string,
    redirectUri: string,
    scopes: string[],
    state: string,
    codeChallenge: string,
  ) {
    const csrf = randomToken(32);
    const authorization = await this.authorizations.save(
      this.authorizations.create({
        clientId,
        userId,
        redirectUri,
        scopes,
        state,
        codeChallenge,
        csrfHash: hash(csrf),
        authorizationCodeHash: null,
        expiresAt: new Date(Date.now() + 10 * 60_000),
      }),
    );
    return { id: authorization.id, csrf };
  }

  async approve(id: string, csrf: string, userId: string) {
    const authorization = await this.authorizations.findOne({
      where: { id, userId },
    });
    if (
      !authorization ||
      authorization.expiresAt <= new Date() ||
      authorization.authorizationCodeHash ||
      !safeEqual(authorization.csrfHash, hash(csrf))
    )
      throw new OAuthError('invalid_request');
    const code = randomToken(32);
    authorization.authorizationCodeHash = hash(code);
    authorization.expiresAt = new Date(Date.now() + 60_000);
    await this.authorizations.save(authorization);
    const callback = new URL(authorization.redirectUri);
    callback.searchParams.set('code', code);
    callback.searchParams.set('state', authorization.state);
    return callback.toString();
  }

  async deny(id: string, csrf: string, userId: string) {
    const authorization = await this.authorizations.findOne({ where: { id, userId } });
    if (
      !authorization ||
      authorization.expiresAt <= new Date() ||
      authorization.authorizationCodeHash ||
      !safeEqual(authorization.csrfHash, hash(csrf))
    )
      throw new OAuthError('invalid_request');
    await this.authorizations.delete({ id });
    const callback = new URL(authorization.redirectUri);
    callback.searchParams.set('error', 'access_denied');
    callback.searchParams.set('state', authorization.state);
    return callback.toString();
  }

  async exchangeCode(body: Record<string, unknown>) {
    if (
      body.grant_type !== 'authorization_code' ||
      typeof body.code !== 'string' ||
      typeof body.client_id !== 'string' ||
      typeof body.redirect_uri !== 'string' ||
      typeof body.code_verifier !== 'string' ||
      !/^[A-Za-z0-9._~-]{43,128}$/.test(body.code_verifier)
    )
      throw new OAuthError('invalid_grant');
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(McpOAuthAuthorization);
      const authorization = await repo.findOne({
        where: { authorizationCodeHash: hash(body.code as string) },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !authorization ||
        authorization.expiresAt <= new Date() ||
        authorization.clientId !== body.client_id ||
        authorization.redirectUri !== body.redirect_uri ||
        !safeEqual(
          createHash('sha256')
            .update(body.code_verifier as string)
            .digest('base64url'),
          authorization.codeChallenge,
        )
      )
        throw new OAuthError('invalid_grant');
      await repo.delete({ id: authorization.id });
      const user = await manager.getRepository(AppUser).findOne({
        where: { id: authorization.userId, active: true },
        select: { id: true },
      });
      if (!user) throw new OAuthError('invalid_grant');
      return this.issue(
        manager.getRepository(McpOAuthToken),
        authorization.clientId,
        user.id,
        authorization.scopes,
      );
    });
  }

  async exchangeRefresh(body: Record<string, unknown>) {
    if (
      body.grant_type !== 'refresh_token' ||
      typeof body.refresh_token !== 'string' ||
      typeof body.client_id !== 'string'
    )
      throw new OAuthError('invalid_grant');
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(McpOAuthToken);
      const token = await repo.findOne({
        where: { refreshTokenHash: hash(body.refresh_token as string) },
        lock: { mode: 'pessimistic_write' },
      });
      if (!token || token.refreshExpiresAt <= new Date() || token.clientId !== body.client_id)
        throw new OAuthError('invalid_grant');
      await repo.delete({ id: token.id });
      const user = await manager.getRepository(AppUser).findOne({
        where: { id: token.userId, active: true },
        select: { id: true },
      });
      if (!user) throw new OAuthError('invalid_grant');
      return this.issue(repo, token.clientId, user.id, token.scopes, token.refreshExpiresAt);
    });
  }

  private async issue(
    repo: Repository<McpOAuthToken>,
    clientId: string,
    userId: string,
    scopes: string[],
    refreshExpiresAt?: Date,
  ) {
    const accessToken = randomToken(40);
    const refreshToken = randomToken(40);
    const refreshExpiry = refreshExpiresAt ?? new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);
    await repo.save(
      repo.create({
        clientId,
        userId,
        scopes,
        accessTokenHash: hash(accessToken),
        refreshTokenHash: hash(refreshToken),
        accessExpiresAt: new Date(Date.now() + ACCESS_TTL_SECONDS * 1000),
        refreshExpiresAt: refreshExpiry,
      }),
    );
    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TTL_SECONDS,
      refresh_token: refreshToken,
      scope: scopes.join(' '),
    };
  }

  async revoke(tokenValue: string) {
    const tokenHash = hash(tokenValue);
    await this.tokens.delete([{ accessTokenHash: tokenHash }, { refreshTokenHash: tokenHash }]);
  }

  async authenticate(request: Request, requiredScope?: string): Promise<OAuthPrincipal> {
    const match = /^Bearer ([A-Za-z0-9_-]{40,128})$/.exec(request.header('authorization') ?? '');
    if (!match) throw new UnauthorizedException();
    const token = await this.tokens.findOne({
      where: { accessTokenHash: hash(match[1]) },
      select: ['id', 'clientId', 'userId', 'scopes', 'accessExpiresAt'],
    });
    if (!token || token.accessExpiresAt <= new Date()) throw new UnauthorizedException();
    const user = await this.users.findOne({
      where: { id: token.userId, active: true },
      select: { id: true },
    });
    if (!user) throw new UnauthorizedException();
    if (requiredScope && !token.scopes.includes(requiredScope)) throw new UnauthorizedException();
    return { userId: token.userId, clientId: token.clientId, scopes: token.scopes };
  }
}

export class OAuthError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

@Controller()
class McpOAuthController {
  constructor(private readonly oauth: McpOAuthService) {}

  private issuer(request: Request) {
    return this.oauth.issuer(request);
  }

  @Get('.well-known/oauth-authorization-server')
  authorizationMetadata(@Req() request: Request) {
    const issuer = this.issuer(request);
    return {
      issuer,
      authorization_endpoint: `${issuer}/api/oauth/authorize`,
      token_endpoint: `${issuer}/api/oauth/token`,
      registration_endpoint: `${issuer}/api/oauth/register`,
      revocation_endpoint: `${issuer}/api/oauth/revoke`,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: SCOPES,
    };
  }

  @Get('.well-known/oauth-protected-resource/api/mcp')
  resourceMetadata(@Req() request: Request) {
    const issuer = this.issuer(request);
    return {
      resource: `${issuer}/api/mcp`,
      authorization_servers: [issuer],
      bearer_methods_supported: ['header'],
      scopes_supported: SCOPES,
    };
  }

  @Post('oauth/register')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async register(@Body() body: Record<string, unknown>, @Res() response: Response) {
    try {
      return response.status(201).json(await this.oauth.register(body));
    } catch (error) {
      if (error instanceof OAuthError) return response.status(400).json({ error: error.code });
      throw error;
    }
  }

  @Get('oauth/authorize')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async authorize(@Req() request: Request, @Res() response: Response) {
    try {
      const parameters = Object.fromEntries(
        new URL(request.originalUrl, 'http://local').searchParams,
      );
      const authorization = await this.oauth.prepareAuthorization(request, parameters);
      const user = await this.oauth.userForRequest(request);
      if (!user) {
        response.redirect(302, `/?mcp_oauth_return=${encodeURIComponent(request.originalUrl)}`);
        return;
      }
      const pending = await this.oauth.createPending(
        authorization.clientId,
        user.id,
        authorization.redirectUri,
        authorization.scopes,
        authorization.state,
        authorization.challenge,
      );
      const scopeLabels = authorization.scopes
        .map((scope) => {
          const operationsScope = scope === 'operations:read';
          return `<li class="permission"><span class="permission-icon" aria-hidden="true">${operationsScope ? '↗' : '◈'}</span><span><strong>${operationsScope ? 'Operaciones' : 'Activos y precios'}</strong><small>${operationsScope ? 'Consultar tu historial de operaciones' : 'Consultar el catálogo de activos y sus precios'}</small></span><span class="read-badge">Solo lectura</span></li>`;
        })
        .join('');
      response.setHeader('Cache-Control', 'no-store');
      response.type('html').send(
        `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>Autorizar acceso · Cryptolio</title>
  <style>
    :root{font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#17211d;background:#f4f7f5;font-synthesis:none;text-rendering:optimizeLegibility}
    *{box-sizing:border-box}
    body{min-height:100vh;margin:0;display:grid;place-items:center;padding:32px 18px;background:radial-gradient(ellipse at 50% 0%,#e0efe6 0,transparent 58%),#f4f7f5}
    main{width:min(100%,480px)}
    .brand{display:flex;align-items:center;gap:11px;margin:0 0 24px 4px;font-size:15px;font-weight:700;letter-spacing:-.02em}
    .brand-mark{display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:#153b2a;color:#fff;font-size:18px;font-weight:800}
    .card{padding:34px;border:1px solid #e4eae6;border-radius:20px;background:#fff;box-shadow:0 18px 55px #183d2a12}
    .eyebrow{margin:0 0 10px;color:#547262;font-size:11px;font-weight:750;letter-spacing:.13em;text-transform:uppercase}
    h1{margin:0;font-size:27px;line-height:1.2;letter-spacing:-.04em}
    .intro{margin:14px 0 22px;color:#59665f;font-size:14px;line-height:1.6}
    .client{display:inline-block;max-width:100%;margin-top:5px;padding:5px 10px;overflow-wrap:anywhere;border:1px solid #e4eae6;border-radius:8px;background:#f8faf8;color:#26382e;font-size:13px;font-weight:650}
    .permissions{display:grid;gap:10px;margin:0;padding:0;list-style:none}
    .permission{display:flex;align-items:center;gap:12px;padding:13px;border:1px solid #e8ede9;border-radius:12px;background:#fbfcfb}
    .permission-icon{display:grid;place-items:center;flex:0 0 34px;height:34px;border-radius:10px;background:#e8f2eb;color:#245a3c;font-size:18px;font-weight:700}
    .permission strong,.permission small{display:block}
    .permission strong{font-size:13px}
    .permission small{margin-top:3px;color:#6b766f;font-size:11px;line-height:1.4}
    .read-badge{margin-left:auto;padding:4px 7px;border-radius:999px;background:#edf5ef;color:#37664a;font-size:10px;font-weight:650;white-space:nowrap}
    .notice{display:flex;gap:10px;margin:18px 0 24px;padding:12px 13px;border-radius:11px;background:#f1f6f2;color:#53645a;font-size:12px;line-height:1.5}
    .notice-icon{color:#38754e;font-weight:800}
    .actions{display:flex;flex-direction:row-reverse;gap:10px}
    button{min-height:43px;padding:0 16px;border:1px solid transparent;border-radius:10px;font:inherit;font-size:13px;font-weight:650;cursor:pointer;transition:background .15s,border-color .15s,transform .15s}
    button:focus-visible{outline:3px solid #96c5a5;outline-offset:2px}
    button:active{transform:translateY(1px)}
    .approve{flex:1;background:#173f2b;color:#fff}
    .approve:hover{background:#21583b}
    .cancel{background:#fff;border-color:#dfe6e1;color:#4e5b53}
    .cancel:hover{background:#f6f8f6}
    .account{margin:17px 0 0;text-align:center;color:#718077;font-size:11px}
    .account strong{color:#4b5c51;font-weight:650}
    @media(max-width:480px){body{padding:20px 14px}.card{padding:25px 20px}h1{font-size:24px}.read-badge{font-size:9px;padding:4px 6px}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition:none!important}}
  </style>
</head>
<body>
  <main>
    <div class="brand"><span class="brand-mark" aria-hidden="true">C</span><span>Cryptolio</span></div>
    <section class="card" aria-labelledby="consent-title">
      <p class="eyebrow">Conexión segura · OAuth</p>
      <h1 id="consent-title">Autorizar acceso</h1>
      <p class="intro"><span class="client">${escapeHtml(authorization.client.clientName)}</span><br>solicita permiso para consultar estos datos de tu cuenta:</p>
      <ul class="permissions">${scopeLabels}</ul>
      <div class="notice"><span class="notice-icon" aria-hidden="true">✓</span><span>Este cliente solo podrá leer la información autorizada. No podrá crear, modificar ni eliminar datos.</span></div>
      <form method="post" action="/api/oauth/authorize/decision">
        <input type="hidden" name="request_id" value="${pending.id}">
        <input type="hidden" name="csrf" value="${pending.csrf}">
        <div class="actions">
          <button class="approve" type="submit" name="decision" value="approve">Autorizar acceso</button>
          <button class="cancel" type="submit" name="decision" value="deny">Cancelar</button>
        </div>
      </form>
    </section>
    <p class="account">Sesión de Cryptolio: <strong>${escapeHtml(user.email)}</strong></p>
  </main>
</body>
</html>`,
      );
    } catch (error) {
      if (error instanceof OAuthError) {
        response.status(400).json({ error: error.code });
        return;
      }
      throw error;
    }
  }

  @Post('oauth/authorize/decision')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async decision(@Req() request: Request, @Res() response: Response) {
    try {
      const user = await this.oauth.userForRequest(request);
      if (!user) {
        response.status(401).send('Inicia sesión en Cryptolio y vuelve a intentarlo.');
        return;
      }
      const body = request.body as Record<string, unknown>;
      if (
        typeof body.request_id !== 'string' ||
        typeof body.csrf !== 'string' ||
        (body.decision !== 'approve' && body.decision !== 'deny')
      )
        throw new OAuthError('invalid_request');
      const redirect =
        body.decision === 'approve'
          ? await this.oauth.approve(body.request_id, body.csrf, user.id)
          : await this.oauth.deny(body.request_id, body.csrf, user.id);
      response.redirect(303, redirect);
    } catch (error) {
      if (error instanceof OAuthError) {
        response.status(400).send('La solicitud de autorización ha caducado o no es válida.');
        return;
      }
      throw error;
    }
  }

  @Post('oauth/token')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async token(
    @Req() request: Request,
    @Body() body: Record<string, unknown>,
    @Res() response: Response,
  ) {
    try {
      if (body.resource !== undefined && body.resource !== `${this.issuer(request)}/api/mcp`)
        throw new OAuthError('invalid_target');
      const result =
        body.grant_type === 'authorization_code'
          ? await this.oauth.exchangeCode(body)
          : await this.oauth.exchangeRefresh(body);
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Pragma', 'no-cache');
      response.json(result);
    } catch (error) {
      if (error instanceof OAuthError) {
        response.status(400).json({ error: error.code });
        return;
      }
      throw error;
    }
  }

  @Post('oauth/revoke')
  async revoke(@Body() body: Record<string, unknown>, @Res() response: Response) {
    if (typeof body.token === 'string') await this.oauth.revoke(body.token);
    response.status(200).json({});
  }
}

@Controller('mcp')
class McpHttpController {
  constructor(
    private readonly oauth: McpOAuthService,
    private readonly queries: QueryBus,
    private readonly currency: CurrencyPresentationService,
  ) {}

  @Post()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async post(@Req() request: Request, @Res() response: Response) {
    let principal: OAuthPrincipal;
    try {
      principal = await this.oauth.authenticate(request);
    } catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error;
      const issuer = this.oauth.issuer(request);
      response.setHeader(
        'WWW-Authenticate',
        `Bearer resource_metadata="${issuer}/.well-known/oauth-protected-resource/api/mcp", scope="${SCOPES.join(' ')}"`,
      );
      response.status(401).json({ error: 'invalid_token' });
      return;
    }

    const server = new McpServer({ name: 'cryptolio', version: '1.0.0' });
    if (principal.scopes.includes('operations:read')) {
      server.registerTool(
        'list_operations',
        {
          title: 'List portfolio operations',
          description: 'Read the authenticated Cryptolio user’s portfolio operations.',
          annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
        },
        async () => {
          const [operations, currency] = await Promise.all([
            this.queries.execute(new ListOperationsQuery({ id: principal.userId, isAdmin: false })),
            this.currency.context(principal.userId),
          ]);
          const presented = Array.isArray(operations)
            ? operations.map((operation) =>
                this.currency.operation(
                  operation as Parameters<CurrencyPresentationService['operation']>[0],
                  currency,
                ),
              )
            : operations;
          return {
            content: [{ type: 'text', text: JSON.stringify(presented) }],
            structuredContent: { operations: presented },
          };
        },
      );
    }
    if (principal.scopes.includes('assets:read')) {
      server.registerTool(
        'list_assets',
        {
          title: 'List available assets',
          description: 'Read Cryptolio’s supported asset catalog.',
          annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
        },
        async () => {
          const assets = await this.queries.execute(new GetAssetCatalogQuery());
          return {
            content: [{ type: 'text', text: JSON.stringify(assets) }],
            structuredContent: { assets },
          };
        },
      );
      server.registerTool(
        'get_asset_prices',
        {
          title: 'Get asset prices',
          description: 'Read current quotes for up to 50 asset symbols.',
          inputSchema: { symbols: z.array(z.string().min(2).max(12)).min(1).max(50) },
          annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
        },
        async ({ symbols }) => {
          const normalized = [...new Set(symbols.map((symbol) => symbol.toUpperCase()))];
          const [snapshot, currency] = await Promise.all([
            this.queries.execute(new GetAssetQuotesQuery(normalized)),
            this.currency.context(principal.userId),
          ]);
          const prices = this.currency.prices(
            snapshot as { prices: Record<string, number | string | null> },
            currency,
          );
          return {
            content: [{ type: 'text', text: JSON.stringify(prices) }],
            structuredContent: prices,
          };
        },
      );
    }

    const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true });
    await server.connect(transport);
    await transport.handleRequest(request, response, request.body);
    await server.close();
  }

  @Get()
  get(@Req() request: Request, @Res() response: Response) {
    return this.methodNotAllowed(request, response);
  }

  @Delete()
  delete(@Req() request: Request, @Res() response: Response) {
    return this.methodNotAllowed(request, response);
  }

  private async methodNotAllowed(_request: Request, response: Response) {
    response.status(405).setHeader('Allow', 'POST');
    response.end();
  }
}

@Module({
  imports: [
    CqrsModule,
    TypeOrmModule.forFeature([AppUser, McpOAuthClient, McpOAuthAuthorization, McpOAuthToken]),
    CurrencyModule,
  ],
  controllers: [McpOAuthController, McpHttpController],
  providers: [McpOAuthService],
})
export class McpModule {}
