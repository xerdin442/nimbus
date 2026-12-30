import { Module, OnModuleInit } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { OrgVerificationModule } from '@src/organizations/org-verification.module';
import { DashboardPaymentConfigController } from './controllers/dashboard/payment-config.controller';
import { PaystackWebhookController } from './controllers/webhooks/paystack-webhook.controller';
import { PaymentConfigService } from './payment-config.service';
import { PaymentGatewayService } from './payment-gateway.service';
import { PaymentWebhooksService } from './payment-webhooks.service';
import { PaymentsService } from './payments.service';
import { PaymentsProcessor } from './payments.processor';
import { PaystackProvider } from './providers/paystack.provider';
import { RETRY_EVENTS_EVERY_MS } from './payments.constants';
import { PAYMENTS_QUEUE, RETRY_EVENTS_JOB } from '@src/common/types/constants';

@Module({
  imports: [
    OrgVerificationModule,
    BullModule.registerQueue({ name: PAYMENTS_QUEUE }),
  ],
  controllers: [DashboardPaymentConfigController, PaystackWebhookController],
  providers: [
    PaymentConfigService,
    PaystackProvider,
    PaymentGatewayService,
    PaymentsService,
    PaymentWebhooksService,
    PaymentsProcessor,
  ],
  exports: [PaymentsService, PaymentGatewayService],
})
export class PaymentsModule implements OnModuleInit {
  constructor(@InjectQueue(PAYMENTS_QUEUE) private readonly queue: Queue) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      RETRY_EVENTS_JOB,
      { every: RETRY_EVENTS_EVERY_MS },
      { name: RETRY_EVENTS_JOB, data: {}, opts: { removeOnComplete: true } },
    );
  }
}
