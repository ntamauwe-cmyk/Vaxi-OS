import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { KnowledgeBasesController } from './knowledge-bases.controller';
import { KnowledgeBasesService } from './knowledge-bases.service';
import { KnowledgeIngestionService } from './knowledge-ingestion.service';
import { KnowledgeEmbeddingsService } from './knowledge-embeddings.service';

@Module({
  imports: [TenantsModule],
  controllers: [KnowledgeBasesController],
  providers: [KnowledgeBasesService, KnowledgeIngestionService, KnowledgeEmbeddingsService],
})
export class KnowledgeModule {}
