import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { MarketplaceController } from './marketplace.controller';
import { MarketplaceService } from './marketplace.service';
import { DomainEventsModule } from '../events/domain-events.module';

@Module({ imports: [TenantsModule, DomainEventsModule], controllers: [MarketplaceController], providers: [MarketplaceService] })
export class MarketplaceModule {}
