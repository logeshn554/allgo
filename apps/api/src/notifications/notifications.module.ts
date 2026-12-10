import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { RealtimeService } from './realtime.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [RealtimeService],
  exports: [RealtimeService],
})
export class NotificationsModule {}
