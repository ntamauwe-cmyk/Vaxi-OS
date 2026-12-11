import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { Public } from '../auth/public.decorator';

@Controller()
@Public()
export class PlatformGrpcController {
  @GrpcMethod('PlatformService', 'Ping')
  ping(message: { requestId?: string }) {
    return {
      service: 'vaxi-api-gateway',
      status: 'ok',
      requestId: message.requestId ?? '',
    };
  }
}
