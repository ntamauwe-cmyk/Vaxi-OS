import { Body, Controller, Get, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { GenerateResearchArtifactDto } from './research.dto';
import { ResearchService } from './research.service';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('research')
export class ResearchController {
  constructor(private readonly research: ResearchService) {}

  @Get('feeds')
  feeds(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.research.feeds(request.principal);
  }

  @Post('generate')
  generate(@Req() request: AuthenticatedRequest, @Body() input: GenerateResearchArtifactDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.research.generate(request.principal, input);
  }
}
