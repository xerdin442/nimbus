import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { eq, isNotNull } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { plans } from '@src/db/schema';
import { Logger } from '@src/common/logger';
import type { PlanSyncFailure } from '@src/common/types';
import { PaystackBillingClient } from './paystack-billing.client';

/** Copies names and prices from Paystack: at start, once a day, and when a platform admin asks. */
@Injectable()
export class PlanSyncService implements OnApplicationBootstrap {
  private readonly logger = Logger(PlanSyncService.name);

  constructor(
    private readonly db: DbService,
    private readonly billingClient: PaystackBillingClient,
  ) {}

  onApplicationBootstrap(): void {
    void this.run().catch((error: unknown) =>
      this.logger.error(`Billing plan bootstrap sync failed: ${String(error)}`),
    );
  }

  /** Retired plans are included, since cinemas can still be paying for them. */
  async run(): Promise<{ changed: number; failures: PlanSyncFailure[] }> {
    if (!this.billingClient.configured) {
      this.logger.warn(
        'PAYSTACK_BILLING_SECRET_KEY is not set; skipped plan price sync',
      );
      return { changed: 0, failures: [] };
    }

    const rows = await this.db.client
      .select()
      .from(plans)
      .where(isNotNull(plans.planCode));

    let changed = 0;
    const failures: PlanSyncFailure[] = [];
    for (const row of rows) {
      try {
        const remote = await this.billingClient.getPlan(row.planCode!);
        if (remote.interval !== row.interval) {
          throw new Error(
            `Paystack bills it ${remote.interval}, not ${row.interval}`,
          );
        }
        const { name, amount, currency } = remote;
        await this.db.client
          .update(plans)
          .set({ name, amount, currency, syncedAt: new Date() })
          .where(eq(plans.id, row.id));
        if (amount !== row.amount || currency !== row.currency) changed++;
      } catch (error) {
        failures.push({ plan: row, error });
        this.logger.warn(
          `Failed to sync Paystack plan ${row.planCode}: ${String(error)}`,
        );
      }
    }
    return { changed, failures };
  }
}
