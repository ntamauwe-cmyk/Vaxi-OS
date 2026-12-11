import { MessageBody, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { Public } from './auth/public.decorator';

@WebSocketGateway({ path: '/ws/v1/events', maxPayload: 64 * 1024 })
@Public()
export class TransportGateway {
  @SubscribeMessage('system.ping')
  ping(@MessageBody() message: { requestId?: string } | null) {
    return { event: 'system.pong', data: { requestId: message?.requestId ?? null, status: 'ok' } };
  }
}
