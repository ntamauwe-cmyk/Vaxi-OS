import { Body, Controller, Get, Post, Req, UnauthorizedException, Param, ParseUUIDPipe } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { CreateTrainingJobDto } from './create-training-job.dto';
import { TrainingJobsService } from './training-jobs.service';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('training/jobs')
export class TrainingJobsController {
  constructor(private readonly trainingJobs: TrainingJobsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.trainingJobs.list(request.principal);
  }

  @Get('datasets')
  datasets(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.trainingJobs.datasets(request.principal);
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() input: CreateTrainingJobDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.trainingJobs.create(request.principal, input);
  }

  @Post(':jobId/start')
  start(@Req() request: AuthenticatedRequest, @Param('jobId', new ParseUUIDPipe()) jobId: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.trainingJobs.start(request.principal, jobId);
  }

  @Post(':jobId/cancel')
  cancel(@Req() request: AuthenticatedRequest, @Param('jobId', new ParseUUIDPipe()) jobId: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.trainingJobs.cancel(request.principal, jobId);
  }
}
