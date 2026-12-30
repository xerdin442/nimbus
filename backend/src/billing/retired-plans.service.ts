import { Injectable } from '@nestjs/common';
import { and, eq, inArray, lte } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { organizations, plans, subscriptions } from '@src/db/schema';
import type { NewSubscription } from '@src/db/schema/types';
import { Logger } from '@src/common/logger';
import { Secrets } from '@src/common/secrets';
import type { CurrentSubscription, OrgContact } from '@src/common/types';
import { PlatformMailService } from '@src/notifications/platform-mail.service';
import {
  planDiscontinuedEmail,
  planDiscontinuedReminderEmail,
} from '@src/notifications/templates';
import {
  DISCONTINUED_CANCEL_MS,
  DISCONTINUED_REMINDER_MS,
  RETIRED_PLANS_DELAY_MS,
} from './billing.constants';
import { PaystackBillingClient } from './paystack-billing.client';
import { SubscriptionsService } from './subscriptions.service';

type Subscriber = { subscription: CurrentSubscription; org: OrgContact };

/**
 * Winds down retired plans. Each cinema is told once, reminded 3 days before its renewal date, and
 * cancelled in Paystack a day before it. The plan works until that date, when Paystack's
 * subscription.disable event turns live sales off. Cinemas that switched or cancelled are left alone.
 */
@Injectable()
export class RetiredPlansService {
  private readonly logger = Logger(RetiredPlansService.name);

  constructor(
    private readonly db: DbService,
    private readonly client: PaystackBillingClient,
    private readonly subscriptions: SubscriptionsService,
    private readonly mail: PlatformMailService,
  ) {}

  async run(): Promise<void> {
    for (const subscriber of await this.subscribers()) {
      const { id } = subscriber.subscription;
      // One failure must not hold up the others. Whatever failed is tried again on the next run.
      await this.email(subscriber).catch((error: unknown) =>
        this.logger.error(
          `Discontinued plan email for subscription ${id} failed: ${String(error)}`,
        ),
      );
      await this.cancel(subscriber).catch((error: unknown) =>
        this.logger.error(
          `Could not cancel subscription ${id} on a retired plan: ${String(error)}`,
        ),
      );
    }
  }

  private async subscribers(): Promise<Subscriber[]> {
    const rows = await this.db.withPlatform((tx) =>
      tx
        .select({
          subscription: subscriptions,
          plan: plans,
          org: {
            id: organizations.id,
            name: organizations.name,
            billingEmail: organizations.billingEmail,
            notificationEmail: organizations.notificationEmail,
          },
        })
        .from(subscriptions)
        .innerJoin(plans, eq(plans.id, subscriptions.planId))
        .innerJoin(
          organizations,
          eq(organizations.id, subscriptions.organizationId),
        )
        .where(
          and(
            eq(plans.isActive, false),
            lte(plans.retiredAt, new Date(Date.now() - RETIRED_PLANS_DELAY_MS)),
            inArray(subscriptions.status, ['active', 'past_due', 'suspended']),
            eq(subscriptions.cancelAtPeriodEnd, false),
          ),
        ),
    );
    return rows.map(({ subscription, plan, org }) => ({
      subscription: { ...subscription, plan },
      org,
    }));
  }

  private async email({ subscription, org }: Subscriber): Promise<void> {
    const { plan, status, discontinuedEmailAt } = subscription;
    const endsAt =
      status === 'past_due'
        ? subscription.graceEndsAt
        : this.renewsAt(subscription);
    // Suspended cinemas have already been told that live sales are off.
    if (status === 'suspended' || !endsAt || endsAt.getTime() < Date.now()) {
      return;
    }

    const isTold =
      discontinuedEmailAt !== null && discontinuedEmailAt >= plan.retiredAt!;
    const remindAt = endsAt.getTime() - DISCONTINUED_REMINDER_MS;
    const needsReminder =
      isTold &&
      status === 'active' &&
      Date.now() >= remindAt &&
      discontinuedEmailAt.getTime() < remindAt;
    if (isTold && !needsReminder) return;

    const build = isTold
      ? planDiscontinuedReminderEmail
      : planDiscontinuedEmail;
    await this.mail.send(
      org.billingEmail ?? org.notificationEmail,
      build({
        orgName: org.name,
        plan,
        replacement: await this.subscriptions.replacementFor(plan, org.id),
        endsAt,
        billingUrl: `${Secrets.DASHBOARD_URL}/billing`,
      }),
    );
    await this.save(subscription, { discontinuedEmailAt: new Date() });
  }

  /** Suspended ones go at once, since Paystack would still charge them next time. */
  private async cancel({ subscription }: Subscriber): Promise<void> {
    const { status, providerSubscriptionCode, providerEmailToken } =
      subscription;
    const renewsAt = this.renewsAt(subscription);
    const isDue =
      status === 'suspended' ||
      (status === 'active' &&
        renewsAt !== null &&
        renewsAt.getTime() - Date.now() <= DISCONTINUED_CANCEL_MS);
    if (!isDue) return;
    if (!providerSubscriptionCode || !providerEmailToken) {
      throw new Error('Paystack has not linked it yet');
    }

    await this.client.disableSubscription(
      providerSubscriptionCode,
      providerEmailToken,
    );
    await this.save(subscription, { cancelAtPeriodEnd: true });
  }

  private renewsAt(subscription: CurrentSubscription): Date | null {
    return subscription.nextPaymentDate ?? subscription.currentPeriodEnd;
  }

  private async save(
    { id, organizationId }: CurrentSubscription,
    values: Partial<NewSubscription>,
  ): Promise<void> {
    await this.db.withTenant({ orgId: organizationId, livemode: true }, (tx) =>
      tx.update(subscriptions).set(values).where(eq(subscriptions.id, id)),
    );
  }
}
