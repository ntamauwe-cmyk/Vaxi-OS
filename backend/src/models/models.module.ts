import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { ModelGatewayController } from './model-gateway.controller';
import { ModelGatewayService } from './model-gateway.service';

@Module({
  imports: [TenantsModule],
  controllers: [ModelGatewayController],
  providers: [ModelGatewayService],
  exports: [ModelGatewayService],
})
export class ModelsModule {}
