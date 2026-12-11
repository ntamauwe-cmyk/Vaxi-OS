import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../auth/public.decorator';
import { HealthService } from './health.service';

@Controller('health')
@Public()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @SkipThrottle()
  live() {
    return { status: 'ok' as const };
  }

  @Get('ready')
  @SkipThrottle()
  async ready() {
    const services = await this.health.inspectDependencies();
    const ready = services.every((service) => service.status === 'ok');
    if (!ready) {
      throw new ServiceUnavailableException({ status: 'unavailable', services });
    }
    return { status: 'ok' as const, services };
  }
}
