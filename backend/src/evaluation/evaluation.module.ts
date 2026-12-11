import { Module } from '@nestjs/common';
import { ModelsModule } from '../models/models.module';
import { TenantsModule } from '../tenants/tenants.module';
import { EvaluationController } from './evaluation.controller';
import { EvaluationService } from './evaluation.service';

@Module({
  imports: [ModelsModule, TenantsModule],
  controllers: [EvaluationController],
  providers: [EvaluationService],
})
export class EvaluationModule {}
