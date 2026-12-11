import { Body, Controller, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { EvaluateOutputDto } from './evaluate-output.dto';
import { EvaluationService } from './evaluation.service';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('evaluation')
export class EvaluationController {
  constructor(private readonly evaluation: EvaluationService) {}

  @Post('evaluate')
  evaluate(@Req() request: AuthenticatedRequest, @Body() input: EvaluateOutputDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.evaluation.evaluate(request.principal, input);
  }
}
