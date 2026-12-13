import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiAccessService } from './api-access.service';

export type ApiClientPrincipal = {
  clientId: string;
  ownerId: string;
  scopes: string[];
};

type AuthenticatedRequest = Request & { apiClient?: ApiClientPrincipal };

@Injectable()
export class ApiClientAuthGuard implements CanActivate {
  constructor(private readonly service: ApiAccessService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.header('authorization');
    const match = /^Bearer ([A-Za-z0-9_-]{40,128})$/.exec(authorization ?? '');
    if (!match) throw new UnauthorizedException();
    request.apiClient = await this.service.authenticate(match[1]);
    return true;
  }
}

export function apiClientPrincipal(request: Request): ApiClientPrincipal {
  const principal = (request as AuthenticatedRequest).apiClient;
  if (!principal) throw new UnauthorizedException();
  return principal;
}

export function requireScope(principal: ApiClientPrincipal, scope: string) {
  if (!principal.scopes.includes(scope)) throw new ForbiddenException('API_SCOPE_INSUFFICIENT');
}
