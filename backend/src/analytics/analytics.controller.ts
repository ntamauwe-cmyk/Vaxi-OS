import { Controller, Get, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { AnalyticsService } from './analytics.service';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('usage')
  usage(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.analytics.usage(request.principal);
  }
}
