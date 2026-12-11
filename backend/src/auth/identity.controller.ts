import { Controller, Get, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from './identity.service';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('users')
export class IdentityController {
  @Get('me')
  async me(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return {
      id: request.principal.userId,
      email: request.principal.email,
      tenant: request.principal.tenantId
        ? { id: request.principal.tenantId, role: request.principal.tenantRole }
        : null,
    };
  }
}
