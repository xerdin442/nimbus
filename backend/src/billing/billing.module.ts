import { Global, Module, OnModuleInit } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import {
  BILLING_QUEUE,
  RETIRED_PLANS_JOB,
  SYNC_PLANS_JOB,
} from '@src/common/types/constants';
import { NotificationsModule } from '@src/notifications/notifications.module';
import { OrganizationsModule } from '@src/organizations/organizations.module';
import { DAY_MS } from '@src/common/util';
import { BillingController } from './controllers/dashboard/billing.controller';
import { BillingWebhookController } from './controllers/webhooks/billing-webhook.controller';
import { BillingOverviewService } from './billing-overview.service';
import { BillingService } from './billing.service';
import { BillingWebhooksService } from './billing-webhooks.service';
import { PaystackBillingClient } from './paystack-billing.client';
import { BillingProcessor } from './billing.processor';
import { PlanSyncService } from './plan-sync.service';
import { RetiredPlansService } from './retired-plans.service';
import { RETIRED_PLANS_EVERY_MS } from './billing.constants';
import { SubscriptionsService } from './subscriptions.service';
import { UsageService } from './usage.service';

@Global()
@Module({
  imports: [
    BullModule.registerQueue({ name: BILLING_QUEUE }),
    NotificationsModule,
    OrganizationsModule,
  ],
  controllers: [BillingController, BillingWebhookController],
  providers: [
    PaystackBillingClient,
    PlanSyncService,
    RetiredPlansService,
    BillingProcessor,
    BillingService,
    BillingWebhooksService,
    SubscriptionsService,
    BillingOverviewService,
    UsageService,
  ],
  exports: [
    BillingOverviewService,
    BillingWebhooksService,
    PaystackBillingClient,
    PlanSyncService,
    SubscriptionsService,
    UsageService,
  ],
})
export class BillingModule implements OnModuleInit {
  constructor(@InjectQueue(BILLING_QUEUE) private readonly queue: Queue) {}

  async onModuleInit() {
    for (const [name, every] of [
      [SYNC_PLANS_JOB, DAY_MS],
      [RETIRED_PLANS_JOB, RETIRED_PLANS_EVERY_MS],
    ] as const) {
      await this.queue.upsertJobScheduler(
        name,
        { every },
        { name, data: {}, opts: { removeOnComplete: true } },
      );
    }
  }
}
