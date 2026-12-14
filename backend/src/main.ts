import { BadRequestException, RequestMethod, ValidationPipe } from '@nestjs/common';
import 'dotenv/config'; // oxlint-disable-line import/no-unassigned-import
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'node:path';
import helmet from 'helmet';
import type { Request, Response, NextFunction } from 'express';
import { AppModule } from './modules/app.module';

function validateProductionEnvironment() {
  if (process.env.NODE_ENV !== 'production') return;
  const required = ['DATABASE_URL', 'AUTH_EMAIL', 'AUTH_PASSWORD', 'AUTH_SECRET', 'MCP_PUBLIC_URL'];
  const missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length)
    throw new Error(`Missing required production settings: ${missing.join(', ')}`);
  if (
    (process.env.AUTH_SECRET?.length ?? 0) < 43 ||
    /replace|change|local|secret|example|placeholder/i.test(process.env.AUTH_SECRET ?? '') ||
    new Set(process.env.AUTH_SECRET ?? '').size < 16
  ) {
    throw new Error('AUTH_SECRET must be a generated secret of at least 32 random bytes');
  }
  if (
    (process.env.AUTH_PASSWORD?.length ?? 0) < 16 ||
    Buffer.byteLength(process.env.AUTH_PASSWORD ?? '') > 72 ||
    process.env.AUTH_PASSWORD === 'dogecoin123' ||
    !/[a-z]/.test(process.env.AUTH_PASSWORD ?? '') ||
    !/[A-Z]/.test(process.env.AUTH_PASSWORD ?? '') ||
    !/[0-9]/.test(process.env.AUTH_PASSWORD ?? '') ||
    !/[^A-Za-z0-9]/.test(process.env.AUTH_PASSWORD ?? '')
  ) {
    throw new Error('AUTH_PASSWORD must be 16+ characters and include mixed character classes');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.AUTH_EMAIL ?? ''))
    throw new Error('AUTH_EMAIL must be a valid email address');
  if (process.env.COOKIE_SECURE !== 'true')
    throw new Error('COOKIE_SECURE=true is required in production');
  try {
    const mcpPublicUrl = new URL(process.env.MCP_PUBLIC_URL!);
    if (
      mcpPublicUrl.protocol !== 'https:' ||
      mcpPublicUrl.pathname !== '/' ||
      mcpPublicUrl.search ||
      mcpPublicUrl.hash
    )
      throw new Error();
  } catch {
    throw new Error('MCP_PUBLIC_URL must be an HTTPS origin without a path');
  }
  try {
    const databaseUrl = new URL(process.env.DATABASE_URL!);
    if (
      !databaseUrl.password ||
      databaseUrl.password === 'crypto_local_change_me' ||
      decodeURIComponent(databaseUrl.password).length < 32 ||
      new Set(decodeURIComponent(databaseUrl.password)).size < 12
    )
      throw new Error('DATABASE_URL must contain a non-default password');
    const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'postgres']);
    const serv00PlaintextOptIn =
      databaseUrl.hostname === 'pgsql16.serv00.com' &&
      process.env.DATABASE_SSL === 'false' &&
      process.env.SERV00_PGSQL_TLS_UNSUPPORTED_ACK === 'true';
    if (
      !localHosts.has(databaseUrl.hostname) &&
      process.env.DATABASE_SSL !== 'true' &&
      !serv00PlaintextOptIn
    )
      throw new Error('DATABASE_SSL=true is required for a remote PostgreSQL server');
    if (serv00PlaintextOptIn)
      console.warn(
        'WARNING: Serv00 PostgreSQL has no TLS; database traffic is unencrypted on the provider network.',
      );
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL');
  }
}

async function bootstrap() {
  validateProductionEnvironment();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", 'ws:', 'wss:'],
        },
      },
    }),
  );
  app.set('trust proxy', 1);
  app.useBodyParser('json', { limit: '400kb' });
  app.useBodyParser('urlencoded', { limit: '8kb', extended: false });
  app.use((request: Request, response: Response, next: NextFunction) => {
    if (request.path.startsWith('/api/')) {
      response.setHeader('Cache-Control', 'no-store, private');
      response.setHeader('Pragma', 'no-cache');
    }
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) return next();
    const origin = request.get('origin');
    const fetchSite = request.get('sec-fetch-site');
    const hasSessionCookie =
      request.headers.cookie?.includes('crypto_session=') ||
      request.headers.cookie?.includes('__Host-crypto_session=') ||
      request.headers.cookie?.includes('crypto_mfa_pending=');
    const hasOAuthConsentCsrf =
      request.path === '/api/oauth/authorize/decision' && request.method === 'POST';
    let originHost: string | null = null;
    try {
      if (origin) originHost = new URL(origin).host;
    } catch {
      return response.status(403).json({ statusCode: 403, message: 'CSRF_ORIGIN_INVALID' });
    }
    if (
      (originHost && originHost !== request.get('host')) ||
      (hasSessionCookie && !originHost && !hasOAuthConsentCsrf) ||
      (fetchSite && fetchSite !== 'same-origin')
    ) {
      return response.status(403).json({ statusCode: 403, message: 'CSRF_ORIGIN_INVALID' });
    }
    return next();
  });
  if (process.env.SERV00_STATIC_FRONTEND === 'true') {
    const frontendDirectory = resolve(process.cwd(), 'frontend/dist');
    app.useStaticAssets(frontendDirectory, { index: false });
    app.use((request: Request, response: Response, next: NextFunction) => {
      if (
        request.method !== 'GET' ||
        request.path.startsWith('/api/') ||
        request.path.startsWith('/.well-known/')
      )
        return next();
      response.sendFile(resolve(frontendDirectory, 'index.html'), (error) => {
        if (error) next(error);
      });
    });
  }
  app.setGlobalPrefix('api', {
    exclude: [
      { path: '.well-known/oauth-authorization-server', method: RequestMethod.GET },
      {
        path: '.well-known/oauth-protected-resource/api/mcp',
        method: RequestMethod.GET,
      },
    ],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      exceptionFactory: () => new BadRequestException('REQUEST_VALIDATION_FAILED'),
    }),
  );
  const defaultHost = process.env.NODE_ENV === 'production' ? '127.0.0.1' : '0.0.0.0';
  await app.listen(process.env.PORT ?? 3001, process.env.HOST ?? defaultHost);
}
void bootstrap();
