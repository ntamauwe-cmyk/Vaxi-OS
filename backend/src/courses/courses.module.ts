import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';

@Module({
  imports: [TenantsModule],
  controllers: [CoursesController],
  providers: [CoursesService],
})
export class CoursesModule {}
