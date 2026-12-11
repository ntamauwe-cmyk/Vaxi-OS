import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { CreateProviderConnectionDto } from './create-provider-connection.dto';
import { GenerateModelDto } from './generate-model.dto';
import { ModelGatewayService } from './model-gateway.service';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller()
export class ModelGatewayController {
  constructor(private readonly models: ModelGatewayService) {}

  @Get('providers')
  listProviders(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.models.listProviders(request.principal);
  }

  @Post('providers')
  createProvider(@Req() request: AuthenticatedRequest, @Body() input: CreateProviderConnectionDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.models.createProvider(request.principal, input);
  }

  @Post('providers/:providerConnectionId/disable')
  disableProvider(
    @Req() request: AuthenticatedRequest,
    @Param('providerConnectionId', new ParseUUIDPipe()) providerConnectionId: string,
  ) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.models.disableProvider(request.principal, providerConnectionId);
  }

  @Post('providers/:providerConnectionId/enable')
  enableProvider(
    @Req() request: AuthenticatedRequest,
    @Param('providerConnectionId', new ParseUUIDPipe()) providerConnectionId: string,
  ) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.models.enableProvider(request.principal, providerConnectionId);
  }

  @Get('models')
  listModels(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.models.listModels(request.principal);
  }

  @Get('models/usage')
  usage(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.models.usage(request.principal);
  }

  @Post('models/generate')
  generate(@Req() request: AuthenticatedRequest, @Body() input: GenerateModelDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.models.generate(request.principal, input);
  }
}
