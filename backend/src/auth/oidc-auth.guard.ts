import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import { IS_PUBLIC_KEY } from './public.decorator';
import { OidcTokenVerifier } from './oidc-token-verifier.service';
import { IdentityService } from './identity.service';

type RequestWithPrincipal = {
  headers: Record<string, string | string[] | undefined>;
  principal?: Awaited<ReturnType<OidcTokenVerifier['verify']>>;
};

@Injectable()
export class OidcAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: OidcTokenVerifier,
    private readonly identities: IdentityService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = this.getRequest(context);
    const authorization = request.headers.authorization;
    const header = Array.isArray(authorization) ? authorization[0] : authorization;
    const token = header?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!token) throw new UnauthorizedException('A bearer access token is required.');

    const external = await this.tokens.verify(token);
    const tenantHeader = request.headers['x-tenant-id'];
    const requestedTenantId = Array.isArray(tenantHeader) ? tenantHeader[0] : tenantHeader;
    request.principal = await this.identities.resolvePrincipal(external, requestedTenantId);
    return true;
  }

  private getRequest(context: ExecutionContext): RequestWithPrincipal {
    if (context.getType<string>() === 'graphql') {
      const request = GqlExecutionContext.create(context).getContext<{ req?: RequestWithPrincipal }>().req;
      if (request) return request;
    } else if (context.getType<string>() === 'http') {
      return context.switchToHttp().getRequest<RequestWithPrincipal>();
    }
    throw new UnauthorizedException('This transport does not expose an authenticated request.');
  }
}
