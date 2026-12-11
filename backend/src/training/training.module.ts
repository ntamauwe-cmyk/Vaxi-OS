import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { TrainingJobsController } from './training-jobs.controller';
import { TrainingJobsService } from './training-jobs.service';
import { DomainEventsModule } from '../events/domain-events.module';

@Module({
  imports: [TenantsModule, DomainEventsModule],
  controllers: [TrainingJobsController],
  providers: [TrainingJobsService],
})
export class TrainingModule {}
