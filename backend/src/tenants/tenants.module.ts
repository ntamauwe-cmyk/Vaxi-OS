import { Module } from '@nestjs/common';
import { TenantDatabaseService } from './tenant-database.service';
import { TenantsController } from './tenants.controller';
import { TenantsService } from './tenants.service';
import { DomainEventsModule } from '../events/domain-events.module';

@Module({
  controllers: [TenantsController],
  imports: [DomainEventsModule],
  providers: [TenantDatabaseService, TenantsService],
  exports: [TenantDatabaseService],
})
export class TenantsModule {}
