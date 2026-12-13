import { Body, Controller, Get, Post, Query, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { CreateTenantDto } from './create-tenant.dto';
import { TenantsService } from './tenants.service';
import { ListDomainEventsDto } from '../events/list-domain-events.dto';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.tenants.listForUser(request.principal);
  }

  @Get('events')
  events(@Req() request: AuthenticatedRequest, @Query() query: ListDomainEventsDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.tenants.listEvents(request.principal, query);
  }

  @Get('activity')
  activity(@Req() request: AuthenticatedRequest, @Query() query: ListDomainEventsDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.tenants.listActivity(request.principal, query);
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() input: CreateTenantDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.tenants.create(request.principal, input);
  }
}
