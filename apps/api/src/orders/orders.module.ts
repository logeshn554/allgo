import { Module } from '@nestjs/common';
import { OrdersController, PaymentsWebhookController } from './orders.controller';

@Module({
  controllers: [OrdersController, PaymentsWebhookController],
})
export class OrdersModule {}
