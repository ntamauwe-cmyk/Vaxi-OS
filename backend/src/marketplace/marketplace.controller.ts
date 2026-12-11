import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { CreateMarketplaceAssetDto } from './create-marketplace-asset.dto';
import { MarketplaceService } from './marketplace.service';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('marketplace/assets')
export class MarketplaceController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.marketplace.list(request.principal);
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() input: CreateMarketplaceAssetDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.marketplace.create(request.principal, input);
  }

  @Post(':assetId/submit')
  submit(@Req() request: AuthenticatedRequest, @Param('assetId', new ParseUUIDPipe()) assetId: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.marketplace.submitForReview(request.principal, assetId);
  }
}
