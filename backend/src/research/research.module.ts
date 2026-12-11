import { Module } from '@nestjs/common';
import { ModelsModule } from '../models/models.module';
import { ResearchController } from './research.controller';
import { ResearchService } from './research.service';

@Module({ imports: [ModelsModule], controllers: [ResearchController], providers: [ResearchService] })
export class ResearchModule {}
