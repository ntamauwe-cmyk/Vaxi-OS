import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({ imports: [TenantsModule], controllers: [AnalyticsController], providers: [AnalyticsService] })
export class AnalyticsModule {}
