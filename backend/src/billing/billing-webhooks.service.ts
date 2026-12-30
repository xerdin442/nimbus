import {
  BadRequestException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { createHash } from 'crypto';
import { and, desc, eq, isNotNull, isNull, lte } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import {
  billingEvents,
  organizations,
  plans,
  subscriptions,
} from '@src/db/schema';
import type {
  BillingEvent,
  NewSubscription,
  Plan,
  Subscription,
  SubscriptionStatus,
} from '@src/db/schema/types';
import { CodedException } from '@src/common/errors';
import { Logger } from '@src/common/logger';
import { Secrets } from '@src/common/secrets';
import type {
  ProcessBillingEventJob,
  SuspendSubscriptionJob,
} from '@src/common/types/job';
import type { OrgContact, RenderedEmail, Transaction } from '@src/common/types';
import { EntitlementsService } from '@src/entitlements/entitlements.service';
import { PlatformMailService } from '@src/notifications/platform-mail.service';
import {
  cardExpiringEmail,
  paymentDeadlineExtendedEmail,
  paymentFailedEmail,
  planDiscontinuedEndedEmail,
  renewalReminderEmail,
  subscriptionActiveEmail,
  subscriptionCancellationScheduledEmail,
  subscriptionCancelledEmail,
  subscriptionSuspendedEmail,
} from '@src/notifications/templates';
import { PaymentProviderError } from '@src/payments/providers/payment-provider.interface';
import { BILLING_GRACE_PERIOD_MS } from './billing.constants';
import {
  BillingEventError,
  type PaystackBillingEvent,
  type PaystackBillingEventData,
  type PaystackBillingWebhook,
} from './billing-events';
import { PaystackBillingClient } from './paystack-billing.client';
import { SubscriptionsService } from './subscriptions.service';
import {
  BILLING_QUEUE,
  PROCESS_BILLING_EVENT_JOB,
  SUSPEND_SUBSCRIPTION_JOB,
} from '@src/common/types/constants';
import { isUUID } from 'class-validator';

const toDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const NO_PENDING_PLAN = {
  pendingPlanId: null,
  pendingSubscriptionCode: null,
  pendingEmailToken: null,
} satisfies Partial<NewSubscription>;

const HANDLED_EVENTS = [
  'subscription.create',
  'charge.success',
  'invoice.create',
  'invoice.update',
  'invoice.payment_failed',
  'subscription.not_renew',
  'subscription.disable',
  'subscription.expiring_cards',
];

const subscriptionCodeOf = (data?: PaystackBillingEventData): string | null =>
  data?.subscription_code ?? data?.subscription?.subscription_code ?? null;

@Injectable()
export class BillingWebhooksService {
  private readonly logger = Logger(BillingWebhooksService.name);

  constructor(
    private readonly db: DbService,
    private readonly client: PaystackBillingClient,
    private readonly subscriptions: SubscriptionsService,
    private readonly entitlements: EntitlementsService,
    private readonly mail: PlatformMailService,
    @InjectQueue(BILLING_QUEUE) private readonly queue: Queue,
  ) {}

  async receive(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<void> {
    if (
      !rawBody ||
      !signature ||
      !this.client.verifyWebhookSignature(rawBody, signature)
    ) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    let payload: PaystackBillingWebhook;
    try {
      payload = JSON.parse(rawBody.toString('utf8')) as PaystackBillingWebhook;
    } catch {
      throw new BadRequestException('Invalid webhook payload');
    }

    const { event, data } = payload;
    if (!event) {
      throw new BadRequestException('Missing webhook event type');
    }

    for (const item of Array.isArray(data) ? data : [data]) {
      await this.store({ event, data: item }, rawBody);
    }
  }

  private async store(
    payload: PaystackBillingEvent,
    rawBody: Buffer,
  ): Promise<void> {
    const data = payload.data ?? {};
    const eventId = await this.insertEvent(payload, data, rawBody);
    if (!eventId) return;

    const job: ProcessBillingEventJob = { eventId };
    await this.queue.add(PROCESS_BILLING_EVENT_JOB, job, {
      jobId: `billing-event-${eventId}`,
      attempts: 8,
      backoff: { type: 'exponential', delay: 5_000 },
      removeOnComplete: true,
      // A kept job would block this event when Paystack sends it again. giveUp() records the failure.
      removeOnFail: true,
    });
  }

  /**
   * Applies one stored event, then marks it processed. Run by the `process-billing-event` job, and
   * when the super admin matches or retries it.
   */
  async process(eventId: string): Promise<void> {
    const [event] = await this.db.client
      .select()
      .from(billingEvents)
      .where(eq(billingEvents.id, eventId));
    if (!event || event.processedAt) return;

    const payload = event.payload as PaystackBillingEvent;
    const data = payload.data ?? {};
    const orgId =
      event.organizationId ?? (await this.resolveOrganization(data));
    if (!orgId) {
      await this.skipUnmatched(event);
      return;
    }
    if (!event.organizationId) {
      await this.updateEvent(eventId, { organizationId: orgId });
    }

    try {
      await this.apply(event, orgId, data);
    } catch (error) {
      await this.updateEvent(eventId, { error: this.reasonFor(error) });
      throw error;
    } finally {
      await Promise.all([
        this.subscriptions.clear(orgId),
        this.entitlements.clear(orgId),
      ]);
    }
  }

  /** Puts an event that keeps failing on the platform page. */
  async giveUp(eventId: string): Promise<void> {
    this.logger.error(`Gave up on billing event ${eventId}`);
    try {
      await this.updateEvent(eventId, { failedAt: new Date() });
    } catch (error) {
      // The page also lists events left waiting for an hour, so this one still turns up.
      this.logger.error(`Could not save that: ${String(error)}`);
    }
  }

  /** Holds the event's row, so the job and an admin can't apply it at the same time. */
  private async apply(
    { id, eventType, createdAt }: BillingEvent,
    orgId: string,
    data: PaystackBillingEventData,
  ): Promise<void> {
    await this.db.client.transaction(async (tx) => {
      const [waiting] = await tx
        .select({ id: billingEvents.id })
        .from(billingEvents)
        .where(and(eq(billingEvents.id, id), isNull(billingEvents.processedAt)))
        .for('update');
      if (!waiting) return;

      await this.dispatch(orgId, eventType, data, createdAt);
      await tx
        .update(billingEvents)
        .set({ processedAt: new Date(), failedAt: null, error: null })
        .where(eq(billingEvents.id, id));
    });
  }

  /** Someone has to match these, unless they have nothing to do with a subscription. */
  private async skipUnmatched({
    id,
    eventType,
    providerEventId,
    planCode,
    subscriptionCode,
  }: BillingEvent): Promise<void> {
    this.logger.warn(
      `No organization for billing event ${eventType} ${providerEventId}`,
    );
    const isForSubscription =
      HANDLED_EVENTS.includes(eventType) &&
      Boolean(planCode ?? subscriptionCode);
    await this.updateEvent(
      id,
      isForSubscription
        ? { failedAt: new Date() }
        : { processedAt: new Date() },
    );
  }

  /** Database errors can hold card tokens, so only messages written for people are kept. */
  private reasonFor(error: unknown): string | null {
    return error instanceof BillingEventError ||
      error instanceof PaymentProviderError
      ? error.message
      : null;
  }

  private async updateEvent(
    id: string,
    values: Partial<BillingEvent>,
  ): Promise<void> {
    await this.db.client
      .update(billingEvents)
      .set(values)
      .where(and(eq(billingEvents.id, id), isNull(billingEvents.processedAt)));
  }

  /** Delayed `suspend-subscription` job: suspends only if the sub is still past due. */
  async suspendIfStillPastDue(
    orgId: string,
    subscriptionId: string,
  ): Promise<void> {
    const subscription = await this.db.withTenant(
      { orgId, livemode: true },
      async (tx) => {
        const [suspended] = await tx
          .update(subscriptions)
          .set({ status: 'suspended', suspendedAt: new Date() })
          .where(
            and(
              eq(subscriptions.id, subscriptionId),
              eq(subscriptions.organizationId, orgId),
              eq(subscriptions.status, 'past_due'),
              lte(subscriptions.graceEndsAt, new Date()),
            ),
          )
          .returning();
        return suspended;
      },
    );
    if (!subscription) return;

    await Promise.all([
      this.subscriptions.clear(orgId),
      this.entitlements.clear(orgId),
    ]);

    const plan = await this.planById(subscription.planId);
    await this.notify(orgId, (org) =>
      subscriptionSuspendedEmail({
        orgName: org.name,
        plan,
        billingUrl: this.billingUrl(),
      }),
    );
  }

  /**
   * Moves the date an unpaid subscription is suspended on, and reopens live sales if that has
   * already happened. `record` runs in the same transaction.
   */
  async extendPaymentDeadline(
    orgId: string,
    graceEndsAt: Date,
    record: (tx: Transaction, before: Subscription) => Promise<void>,
  ): Promise<void> {
    const before = await this.db.withTenant(
      { orgId, livemode: true },
      async (tx) => {
        const [subscription] = await tx
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.organizationId, orgId))
          .orderBy(desc(subscriptions.startedAt))
          .limit(1)
          .for('update');
        if (
          subscription?.status !== 'past_due' &&
          subscription?.status !== 'suspended'
        ) {
          throw new CodedException(
            HttpStatus.CONFLICT,
            'subscription_current',
            'This subscription does not need a payment',
          );
        }
        if (
          subscription.graceEndsAt &&
          graceEndsAt.getTime() <= subscription.graceEndsAt.getTime()
        ) {
          throw new CodedException(
            HttpStatus.CONFLICT,
            'grace_already_longer',
            'They already have until then, or longer',
            { graceEndsAt: subscription.graceEndsAt },
          );
        }

        await tx
          .update(subscriptions)
          .set({ status: 'past_due', graceEndsAt, suspendedAt: null })
          .where(eq(subscriptions.id, subscription.id));
        await record(tx, subscription);
        // Before the commit, so the date is never saved without its job. The old job does nothing.
        await this.scheduleSuspension(orgId, {
          id: subscription.id,
          graceEndsAt,
        });
        return subscription;
      },
    );
    await Promise.all([
      this.subscriptions.clear(orgId),
      this.entitlements.clear(orgId),
    ]);

    const plan = await this.planById(before.planId);
    await this.notify(orgId, (org) =>
      paymentDeadlineExtendedEmail({
        orgName: org.name,
        plan,
        graceEndsAt,
        isReopened: before.status === 'suspended',
        billingUrl: this.billingUrl(),
      }),
    );
  }

  private async insertEvent(
    payload: PaystackBillingEvent,
    data: PaystackBillingEventData,
    rawBody: Buffer,
  ): Promise<string | null> {
    const orgId = await this.resolveOrganization(data);
    const subscriptionCode = subscriptionCodeOf(data);
    const planCode = data.plan?.plan_code ?? null;
    const providerEventId =
      data.id !== undefined
        ? String(data.id)
        : data.invoice_code
          ? data.invoice_code
          : subscriptionCode
            ? [subscriptionCode, data.expiry_date].filter(Boolean).join(':')
            : createHash('sha256').update(rawBody).digest('hex');

    const [inserted] = await this.db.client
      .insert(billingEvents)
      .values({
        organizationId: orgId,
        provider: 'paystack',
        eventType: payload.event!,
        providerEventId,
        subscriptionCode,
        planCode,
        customerCode: data.customer?.customer_code ?? null,
        payload,
      })
      .onConflictDoNothing()
      .returning({ id: billingEvents.id });
    if (inserted) return inserted.id;

    const [existing] = await this.db.client
      .select({
        id: billingEvents.id,
        processedAt: billingEvents.processedAt,
      })
      .from(billingEvents)
      .where(
        and(
          eq(billingEvents.provider, 'paystack'),
          eq(billingEvents.eventType, payload.event!),
          eq(billingEvents.providerEventId, providerEventId),
        ),
      );
    return existing && !existing.processedAt ? existing.id : null;
  }

  private async dispatch(
    orgId: string,
    eventType: string,
    data: PaystackBillingEventData,
    receivedAt: Date,
  ): Promise<void> {
    switch (eventType) {
      case 'subscription.create':
        await this.onSubscriptionCreate(orgId, data);
        break;
      case 'charge.success':
        await this.onChargeSuccess(orgId, data);
        break;
      case 'invoice.create':
        await this.onInvoiceCreate(orgId, data);
        break;
      case 'invoice.update':
        await this.onInvoiceUpdate(orgId, data, receivedAt);
        break;
      case 'invoice.payment_failed':
        await this.onPaymentFailed(orgId, data, receivedAt);
        break;
      case 'subscription.not_renew':
        await this.onNotRenew(orgId, data);
        break;
      case 'subscription.disable':
        await this.onSubscriptionDisable(orgId, data);
        break;
      case 'subscription.expiring_cards':
        await this.onCardExpiring(orgId, data);
        break;
      default:
        this.logger.warn(`Unhandled billing event ${eventType}`);
    }
  }

  private async onSubscriptionCreate(
    orgId: string,
    data: PaystackBillingEventData,
  ): Promise<void> {
    const plan = await this.findPlan(data);
    if (!plan) {
      throw this.unknownPlan(data);
    }

    const existing = await this.findSubscription(orgId, data);
    const incomingCode = subscriptionCodeOf(data);

    if (existing && this.startsLater(existing, data, plan)) {
      await this.updateSubscription(existing, {
        pendingSubscriptionCode: incomingCode,
        pendingEmailToken:
          data.email_token ?? data.subscription?.email_token ?? null,
      });
      return;
    }
    if (existing && this.isStaleCreate(existing, data, plan)) {
      this.logger.warn(
        `Ignored late subscription.create ${incomingCode} for org ${orgId}`,
      );
      return;
    }

    const state = this.subscriptionState(
      data.status ?? data.subscription?.status,
    );
    const graceEndsAt =
      state.status === 'past_due'
        ? new Date(Date.now() + BILLING_GRACE_PERIOD_MS)
        : null;
    const nextPaymentDate =
      toDate(data.next_payment_date ?? data.subscription?.next_payment_date) ??
      existing?.nextPaymentDate ??
      null;
    const values: Partial<NewSubscription> = {
      providerCustomerCode:
        data.customer?.customer_code ?? existing?.providerCustomerCode ?? null,
      providerSubscriptionCode:
        incomingCode ?? existing?.providerSubscriptionCode ?? null,
      providerEmailToken:
        data.email_token ??
        data.subscription?.email_token ??
        existing?.providerEmailToken ??
        null,
      authorizationCode:
        data.authorization?.authorization_code ??
        existing?.authorizationCode ??
        null,
      currentPeriodStart:
        toDate(data.created_at ?? data.createdAt) ??
        existing?.currentPeriodStart ??
        existing?.startedAt ??
        new Date(),
      currentPeriodEnd: nextPaymentDate,
      nextPaymentDate,
      graceEndsAt,
      cancelAtPeriodEnd: state.cancelAtPeriodEnd,
      // A new subscription is authoritative: any scheduled downgrade is superseded.
      ...NO_PENDING_PLAN,
      ...(state.status === 'active'
        ? { suspendedAt: null, cancelledAt: null }
        : {}),
      ...(state.status === 'cancelled' ? { cancelledAt: new Date() } : {}),
    };

    if (existing) {
      await this.disableReplaced(existing, incomingCode);
      await this.db.withTenant({ orgId, livemode: true }, (tx) =>
        tx
          .update(subscriptions)
          .set({ ...values, planId: plan.id, status: state.status })
          .where(eq(subscriptions.id, existing.id)),
      );
      if (state.status === 'past_due') {
        await this.scheduleSuspension(orgId, {
          ...existing,
          graceEndsAt,
        });
      }
      return;
    }

    const insert: NewSubscription = {
      organizationId: orgId,
      planId: plan.id,
      status: state.status,
      startedAt: toDate(data.created_at ?? data.createdAt) ?? new Date(),
      ...values,
    };
    const [created] = await this.db.withTenant(
      { orgId, livemode: true },
      (tx) => tx.insert(subscriptions).values(insert).returning(),
    );

    if (state.status === 'past_due') {
      await this.scheduleSuspension(orgId, created);
    }
  }

  private async onChargeSuccess(
    orgId: string,
    data: PaystackBillingEventData,
  ): Promise<void> {
    const existing = await this.startPendingIfPaid(
      await this.findSubscription(orgId, data),
      data,
    );
    if (
      existing &&
      !data.metadata?.planId &&
      this.isSuperseded(existing, data)
    ) {
      return;
    }

    const plan =
      (await this.findPlan(data)) ??
      (existing ? await this.planById(existing.planId) : null);
    if (!existing && !plan) {
      throw this.unknownPlan(data);
    }

    const paidAt = toDate(data.paid_at) ?? new Date();
    const isReplacing = Boolean(
      existing?.providerSubscriptionCode &&
      data.metadata?.replaces === existing.providerSubscriptionCode,
    );
    if (existing && isReplacing) {
      await this.disableReplaced(existing, subscriptionCodeOf(data));
    }
    // What the new subscription can't take over from the one it replaces.
    const linked = isReplacing ? null : existing;
    const nextPaymentDate =
      toDate(data.next_payment_date ?? data.subscription?.next_payment_date) ??
      linked?.nextPaymentDate ??
      null;
    const values: Partial<NewSubscription> = {
      ...(isReplacing ? NO_PENDING_PLAN : {}),
      providerCustomerCode:
        data.customer?.customer_code ?? existing?.providerCustomerCode ?? null,
      // subscription.create is authoritative; a charge must not overwrite the linked code.
      providerSubscriptionCode:
        linked?.providerSubscriptionCode ?? subscriptionCodeOf(data) ?? null,
      providerEmailToken:
        linked?.providerEmailToken ??
        data.email_token ??
        data.subscription?.email_token ??
        null,
      authorizationCode:
        linked?.authorizationCode ??
        data.authorization?.authorization_code ??
        null,
      currentPeriodStart: paidAt,
      currentPeriodEnd: nextPaymentDate ?? linked?.currentPeriodEnd ?? null,
      nextPaymentDate,
      graceEndsAt: null,
      suspendedAt: null,
      cancelledAt: null,
      cancelAtPeriodEnd:
        data.subscription?.status === 'non-renewing'
          ? true
          : (linked?.cancelAtPeriodEnd ?? false),
    };

    if (existing) {
      await this.db.withTenant({ orgId, livemode: true }, (tx) =>
        tx
          .update(subscriptions)
          .set({
            ...values,
            planId: plan?.id ?? existing.planId,
            status: 'active',
          })
          .where(eq(subscriptions.id, existing.id)),
      );
    } else {
      const insert: NewSubscription = {
        organizationId: orgId,
        planId: plan!.id,
        status: 'active',
        startedAt: paidAt,
        ...values,
      };
      await this.db.withTenant({ orgId, livemode: true }, (tx) =>
        tx.insert(subscriptions).values(insert),
      );
    }

    await this.notify(orgId, (org) =>
      subscriptionActiveEmail({
        orgName: org.name,
        plan,
        billingUrl: this.billingUrl(),
        nextPaymentDate,
      }),
    );
  }

  private async onInvoiceCreate(
    orgId: string,
    data: PaystackBillingEventData,
  ): Promise<void> {
    const existing = await this.findSubscription(orgId, data);
    if (!existing || this.isForAnother(existing, data)) return;

    const nextPaymentDate = toDate(
      data.next_payment_date ?? data.subscription?.next_payment_date,
    );
    // One that was tried again late can be about a renewal that has passed.
    if (!nextPaymentDate || nextPaymentDate.getTime() <= Date.now()) return;

    await this.db.withTenant({ orgId, livemode: true }, (tx) =>
      tx
        .update(subscriptions)
        .set({ nextPaymentDate, currentPeriodEnd: nextPaymentDate })
        .where(eq(subscriptions.id, existing.id)),
    );

    const plan = await this.planById(existing.planId);
    // Retired plans end instead of renewing.
    if (existing.status === 'active' && plan?.isActive) {
      await this.notify(orgId, (org) =>
        renewalReminderEmail({
          orgName: org.name,
          plan,
          billingUrl: this.billingUrl(),
          nextPaymentDate,
        }),
      );
    }
  }

  private async onInvoiceUpdate(
    orgId: string,
    data: PaystackBillingEventData,
    receivedAt: Date,
  ): Promise<void> {
    if (data.status === 'success') {
      await this.onChargeSuccess(orgId, data);
    } else if (data.status === 'failed') {
      await this.onPaymentFailed(orgId, data, receivedAt);
    }
  }

  private async onPaymentFailed(
    orgId: string,
    data: PaystackBillingEventData,
    receivedAt: Date,
  ): Promise<void> {
    const existing = await this.startPendingIfPaid(
      await this.findSubscription(orgId, data),
      data,
    );
    if (
      !existing ||
      existing.status === 'cancelled' ||
      // Live sales are already off, and they've been told.
      existing.status === 'suspended' ||
      this.isForAnother(existing, data) ||
      // They've paid since. This one was tried again late.
      (existing.currentPeriodStart && receivedAt < existing.currentPeriodStart)
    ) {
      return;
    }

    const wasPastDue = existing.status === 'past_due';
    const graceEndsAt =
      existing.graceEndsAt ?? new Date(Date.now() + BILLING_GRACE_PERIOD_MS);

    await this.db.withTenant({ orgId, livemode: true }, (tx) =>
      tx
        .update(subscriptions)
        .set({ status: 'past_due', graceEndsAt })
        .where(eq(subscriptions.id, existing.id)),
    );
    await this.scheduleSuspension(orgId, {
      ...existing,
      graceEndsAt,
    });

    if (!wasPastDue) {
      const plan = await this.planById(existing.planId);
      await this.notify(orgId, (org) =>
        paymentFailedEmail({
          orgName: org.name,
          plan,
          graceEndsAt,
          billingUrl: this.billingUrl(),
        }),
      );
    }
  }

  private async onNotRenew(
    orgId: string,
    data: PaystackBillingEventData,
  ): Promise<void> {
    const existing = await this.findSubscription(orgId, data);
    if (
      !existing ||
      existing.status === 'cancelled' ||
      this.isForAnother(existing, data)
    ) {
      return;
    }

    await this.db.withTenant({ orgId, livemode: true }, (tx) =>
      tx
        .update(subscriptions)
        .set({ cancelAtPeriodEnd: true })
        .where(eq(subscriptions.id, existing.id)),
    );

    const plan = await this.planById(existing.planId);
    // They're moving to another plan, or RetiredPlansService has told them when this one ends.
    if (existing.pendingPlanId || (plan && !plan.isActive)) return;
    await this.notify(orgId, (org) =>
      subscriptionCancellationScheduledEmail({
        orgName: org.name,
        plan,
        billingUrl: this.billingUrl(),
        accessUntil:
          existing.currentPeriodEnd ?? existing.nextPaymentDate ?? new Date(),
      }),
    );
  }

  private async onSubscriptionDisable(
    orgId: string,
    data: PaystackBillingEventData,
  ): Promise<void> {
    const existing = await this.findSubscription(orgId, data);
    if (!existing) return;
    if (
      existing.pendingSubscriptionCode &&
      subscriptionCodeOf(data) === existing.pendingSubscriptionCode
    ) {
      await this.updateSubscription(existing, NO_PENDING_PLAN);
      return;
    }
    if (this.isForAnother(existing, data)) return;
    // The old plan's end is the new one's start, so there is no gap to cancel for.
    if (existing.pendingPlanId) {
      if (existing.pendingSubscriptionCode && !this.isPaidUp(existing)) {
        await this.startPending(existing);
      }
      return;
    }

    await this.db.withTenant({ orgId, livemode: true }, (tx) =>
      tx
        .update(subscriptions)
        .set({
          status: 'cancelled',
          cancelAtPeriodEnd: false,
          cancelledAt: new Date(),
          graceEndsAt: null,
        })
        .where(eq(subscriptions.id, existing.id)),
    );

    const plan = await this.planById(existing.planId);
    if (plan && !plan.isActive) {
      const replacement = await this.subscriptions.replacementFor(plan, orgId);
      await this.notify(orgId, (org) =>
        planDiscontinuedEndedEmail({
          orgName: org.name,
          plan,
          replacement,
          billingUrl: this.billingUrl(),
        }),
      );
      return;
    }
    await this.notify(orgId, (org) =>
      subscriptionCancelledEmail({
        orgName: org.name,
        plan,
        billingUrl: this.billingUrl(),
      }),
    );
  }

  private async onCardExpiring(
    orgId: string,
    data: PaystackBillingEventData,
  ): Promise<void> {
    const existing = await this.findSubscription(orgId, data);
    const code = subscriptionCodeOf(data);
    if (
      !existing ||
      existing.status === 'cancelled' ||
      (this.isForAnother(existing, data) &&
        code !== existing.pendingSubscriptionCode)
    ) {
      return;
    }

    await this.notify(orgId, (org) =>
      cardExpiringEmail({
        orgName: org.name,
        billingUrl: this.billingUrl(),
      }),
    );
  }

  private async scheduleSuspension(
    orgId: string,
    subscription: Pick<Subscription, 'id' | 'graceEndsAt'>,
  ): Promise<void> {
    const graceEndsAt = subscription.graceEndsAt;
    if (!graceEndsAt) return;

    const job: SuspendSubscriptionJob = {
      orgId,
      subscriptionId: subscription.id,
    };
    await this.queue.add(SUSPEND_SUBSCRIPTION_JOB, job, {
      jobId: `suspend-${subscription.id}-${graceEndsAt.getTime()}`,
      delay: Math.max(0, graceEndsAt.getTime() - Date.now()),
      attempts: 5,
      backoff: { type: 'exponential', delay: 5_000 },
      removeOnComplete: true,
      removeOnFail: 1000,
    });
  }

  private isPaidUp({
    nextPaymentDate,
    currentPeriodEnd,
  }: Subscription): boolean {
    const endsAt = nextPaymentDate ?? currentPeriodEnd;
    return endsAt !== null && endsAt.getTime() > Date.now();
  }

  /**
   * True for a pending plan's subscription.create while the old plan is still paid for. Paystack
   * can send it as soon as the change is scheduled, long before the first charge.
   */
  private startsLater(
    existing: Subscription,
    data: PaystackBillingEventData,
    incomingPlan: Plan,
  ): boolean {
    return (
      !data.metadata?.planId &&
      existing.pendingPlanId === incomingPlan.id &&
      this.isPaidUp(existing)
    );
  }

  /** The pending plan starts with its first payment, whether that goes through or not. */
  private async startPendingIfPaid(
    existing: Subscription | null,
    data: PaystackBillingEventData,
  ): Promise<Subscription | null> {
    if (!existing?.pendingPlanId || data.metadata?.planId) return existing;

    const code = subscriptionCodeOf(data);
    const isPending = code
      ? code === existing.pendingSubscriptionCode
      : (await this.findPlan(data))?.id === existing.pendingPlanId;
    return isPending ? this.startPending(existing) : existing;
  }

  private startPending(existing: Subscription): Promise<Subscription> {
    return this.updateSubscription(existing, {
      planId: existing.pendingPlanId!,
      providerSubscriptionCode: existing.pendingSubscriptionCode,
      providerEmailToken: existing.pendingEmailToken,
      cancelAtPeriodEnd: false,
      ...NO_PENDING_PLAN,
    });
  }

  private async updateSubscription(
    { id, organizationId }: Subscription,
    values: Partial<NewSubscription>,
  ): Promise<Subscription> {
    const [updated] = await this.db.withTenant(
      { orgId: organizationId, livemode: true },
      (tx) =>
        tx
          .update(subscriptions)
          .set(values)
          .where(eq(subscriptions.id, id))
          .returning(),
    );
    return updated;
  }

  /**
   * True for a late subscription.create from a subscription that was since replaced. A newer one is
   * a checkout or a scheduled change, whose payment may not have been reported yet.
   */
  private isStaleCreate(
    existing: Subscription,
    data: PaystackBillingEventData,
    incomingPlan: Plan,
  ): boolean {
    if (data.metadata?.planId) return false;
    if (existing.pendingPlanId === incomingPlan.id) return false;
    // Paid for, and waiting for its own subscription.
    if (!existing.providerSubscriptionCode) {
      return existing.planId !== incomingPlan.id;
    }
    if (!this.isSuperseded(existing, data)) return false;

    const createdAt = toDate(data.created_at ?? data.createdAt);
    return (
      !createdAt ||
      createdAt <= (existing.currentPeriodStart ?? existing.startedAt)
    );
  }

  /** Like isSuperseded, but also while a new subscription is paid for and not linked yet. */
  private isForAnother(
    existing: Subscription,
    data: PaystackBillingEventData,
  ): boolean {
    const code = subscriptionCodeOf(data);
    return code !== null && code !== existing.providerSubscriptionCode;
  }

  private isSuperseded(
    existing: Subscription,
    data: PaystackBillingEventData,
  ): boolean {
    const code = subscriptionCodeOf(data);
    return Boolean(
      code &&
      existing.providerSubscriptionCode &&
      code !== existing.providerSubscriptionCode,
    );
  }

  /**
   * Cancels a cinema's subscriptions in Paystack, other than `keepCode`. It runs before anything is
   * saved, so if Paystack can't be reached the event is tried again instead of charging twice.
   */
  private async disableReplaced(
    existing: Subscription,
    keepCode: string | null,
  ): Promise<void> {
    const replaced = [
      // A cancelled one has nothing left to cancel.
      ...(existing.status === 'cancelled'
        ? []
        : [[existing.providerSubscriptionCode, existing.providerEmailToken]]),
      [existing.pendingSubscriptionCode, existing.pendingEmailToken],
    ];
    for (const [code, token] of replaced) {
      if (!code || !token || code === keepCode) continue;
      try {
        await this.client.disableSubscription(code, token);
      } catch (error) {
        // Paystack refuses to cancel a subscription twice.
        if (
          !(error instanceof PaymentProviderError) ||
          error.kind !== 'rejected'
        ) {
          throw error;
        }
        this.logger.warn(
          `Could not disable replaced subscription ${code}: ${String(error)}`,
        );
      }
    }
  }

  private async findSubscription(
    orgId: string,
    data: PaystackBillingEventData,
  ): Promise<Subscription | null> {
    const subscriptionCode = subscriptionCodeOf(data);
    const customerCode = data.customer?.customer_code ?? null;

    return this.db.withTenant({ orgId, livemode: true }, async (tx) => {
      if (subscriptionCode) {
        const [byCode] = await tx
          .select()
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.organizationId, orgId),
              eq(subscriptions.providerSubscriptionCode, subscriptionCode),
            ),
          );
        if (byCode) return byCode;
      }

      if (customerCode) {
        const [byCustomer] = await tx
          .select()
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.organizationId, orgId),
              eq(subscriptions.providerCustomerCode, customerCode),
            ),
          )
          .orderBy(desc(subscriptions.startedAt))
          .limit(1);
        if (byCustomer) return byCustomer;
      }

      // A new billing email is a new customer in Paystack.
      const [latest] = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.organizationId, orgId))
        .orderBy(desc(subscriptions.startedAt))
        .limit(1);
      return latest ?? null;
    });
  }

  private unknownPlan({ plan }: PaystackBillingEventData): BillingEventError {
    return new BillingEventError(
      plan?.plan_code
        ? `No plan in Nimbus has the code ${plan.plan_code}. Add it, then try again.`
        : 'Paystack didn’t say which plan this is for.',
    );
  }

  private async findPlan(data: PaystackBillingEventData): Promise<Plan | null> {
    const planId = data.metadata?.planId;
    if (planId && isUUID(planId, 'all')) {
      const plan = await this.planById(planId);
      if (plan) return plan;
    }

    const planCode = data.plan?.plan_code;
    if (!planCode) return null;

    const [plan] = await this.db.client
      .select()
      .from(plans)
      .where(eq(plans.planCode, planCode));
    return plan ?? null;
  }

  private async planById(planId: string): Promise<Plan | null> {
    const [plan] = await this.db.client
      .select()
      .from(plans)
      .where(eq(plans.id, planId));
    return plan ?? null;
  }

  private async resolveOrganization(
    data: PaystackBillingEventData,
  ): Promise<string | null> {
    const metadataOrgId = data.metadata?.orgId;
    if (metadataOrgId && isUUID(metadataOrgId, 'all')) {
      const [org] = await this.db.client
        .select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, metadataOrgId));
      if (org) return org.id;
    }

    const email = data.customer?.email?.toLowerCase();
    if (email) {
      const [org] = await this.db.client
        .select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.billingEmail, email));
      if (org) return org.id;
    }

    // Paystack keeps a customer's first email, and renewals don't say which cinema they're for.
    for (const [column, code] of [
      [billingEvents.subscriptionCode, subscriptionCodeOf(data)],
      [billingEvents.customerCode, data.customer?.customer_code],
    ] as const) {
      if (!code) continue;
      const [event] = await this.db.client
        .select({ organizationId: billingEvents.organizationId })
        .from(billingEvents)
        .where(and(eq(column, code), isNotNull(billingEvents.organizationId)))
        .orderBy(desc(billingEvents.createdAt))
        .limit(1);
      if (event?.organizationId) return event.organizationId;
    }

    return null;
  }

  private subscriptionState(status?: string): {
    status: SubscriptionStatus;
    cancelAtPeriodEnd: boolean;
  } {
    switch (status) {
      case 'non-renewing':
        return { status: 'active', cancelAtPeriodEnd: true };
      case 'attention':
        return { status: 'past_due', cancelAtPeriodEnd: false };
      case 'cancelled':
      case 'completed':
        return { status: 'cancelled', cancelAtPeriodEnd: false };
      default:
        return { status: 'active', cancelAtPeriodEnd: false };
    }
  }

  private async notify(
    orgId: string,
    build: (org: OrgContact) => RenderedEmail,
  ): Promise<void> {
    const [org] = await this.db.client
      .select({
        id: organizations.id,
        name: organizations.name,
        billingEmail: organizations.billingEmail,
        notificationEmail: organizations.notificationEmail,
      })
      .from(organizations)
      .where(eq(organizations.id, orgId));
    if (!org) return;

    try {
      await this.mail.send(
        org.billingEmail ?? org.notificationEmail,
        build(org),
      );
    } catch (error) {
      this.logger.error(
        `Billing email to org ${orgId} failed: ${String(error)}`,
      );
    }
  }

  private billingUrl(): string {
    return `${Secrets.DASHBOARD_URL}/billing`;
  }
}
