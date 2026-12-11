import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { ModelsModule } from '../models/models.module';
import { AgentsController } from './agents.controller';
import { AgentsService } from './agents.service';
import { DomainEventsModule } from '../events/domain-events.module';

@Module({
  imports: [TenantsModule, ModelsModule, DomainEventsModule],
  controllers: [AgentsController],
  providers: [AgentsService],
})
export class AgentsModule {}
