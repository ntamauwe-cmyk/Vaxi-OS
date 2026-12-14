import { Module } from '@nestjs/common';
import { ModelsModule } from '../models/models.module';
import { TenantsModule } from '../tenants/tenants.module';
import { ResearchController } from './research.controller';
import { ResearchService } from './research.service';

@Module({ imports: [ModelsModule, TenantsModule], controllers: [ResearchController], providers: [ResearchService] })
export class ResearchModule {}
