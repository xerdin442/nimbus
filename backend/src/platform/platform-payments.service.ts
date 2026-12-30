import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  isNotNull,
  isNull,
  lt,
  or,
  type SQL,
} from 'drizzle-orm';
import type { PaystackBillingEvent } from '@src/billing/billing-events';
import { BillingWebhooksService } from '@src/billing/billing-webhooks.service';
import type { PaginationDto } from '@src/common/dto/pagination.dto';
import { CodedException } from '@src/common/errors';
import { Logger } from '@src/common/logger';
import {
  CINEMA_COLUMNS,
  type PaginatedResult,
  type PlatformAdminContext,
  type PlatformPaymentView,
} from '@src/common/types';
import { DbService } from '@src/db/db.service';
import { billingEvents, organizations, plans } from '@src/db/schema';
import type { BillingEvent } from '@src/db/schema/types';
import { PlatformCinemasService } from './platform-cinemas.service';
import { PlatformLogsService } from './platform-logs.service';
import { PAYMENT_OVERDUE_MS } from './platform.constants';

const customerEmailOf = ({ payload }: Pick<BillingEvent, 'payload'>) =>
  (payload as PaystackBillingEvent).data?.customer?.email ?? null;

@Injectable()
export class PlatformPaymentsService {
  private readonly logger = Logger(PlatformPaymentsService.name);

  constructor(
    private readonly db: DbService,
    private readonly billing: BillingWebhooksService,
    private readonly cinemas: PlatformCinemasService,
    private readonly logs: PlatformLogsService,
  ) {}

  async list({
    page = 1,
    limit = 20,
  }: PaginationDto): Promise<PaginatedResult<PlatformPaymentView>> {
    const needsAttention = and(
      isNull(billingEvents.processedAt),
      or(
        isNotNull(billingEvents.failedAt),
        lt(billingEvents.createdAt, new Date(Date.now() - PAYMENT_OVERDUE_MS)),
      ),
    );
    const [total, rows] = await Promise.all([
      this.db.client.$count(billingEvents, needsAttention),
      this.db.client
        .select({
          event: billingEvents,
          cinema: CINEMA_COLUMNS,
          planName: plans.name,
        })
        .from(billingEvents)
        .leftJoin(
          organizations,
          eq(organizations.id, billingEvents.organizationId),
        )
        .leftJoin(plans, eq(plans.planCode, billingEvents.planCode))
        .where(needsAttention)
        .orderBy(desc(billingEvents.createdAt), desc(billingEvents.id))
        .limit(limit)
        .offset((page - 1) * limit),
    ]);
    const totalPages = Math.ceil(total / limit);

    return {
      data: rows.map(({ event, cinema, planName }) => {
        // The rest of the payload holds card tokens.
        const { amount, currency, reference } =
          (event.payload as PaystackBillingEvent).data ?? {};
        return {
          id: event.id,
          eventType: event.eventType,
          planCode: event.planCode,
          subscriptionCode: event.subscriptionCode,
          error: event.error,
          createdAt: event.createdAt,
          cinema,
          planName,
          customerEmail: customerEmailOf(event),
          amount: amount ?? null,
          currency: currency ?? null,
          reference: reference ?? null,
        };
      }),
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async match(
    id: string,
    organizationId: string,
    actor: PlatformAdminContext,
  ): Promise<{ matched: number; failed: number }> {
    const [event, cinema] = await Promise.all([
      this.waiting(id),
      this.cinemas.get(organizationId),
    ]);
    if (event.organizationId) {
      throw new CodedException(
        HttpStatus.CONFLICT,
        'payment_already_matched',
        'This already belongs to a cinema',
      );
    }

    await this.db.client.transaction(async (tx) => {
      const matched = await tx
        .update(billingEvents)
        .set({ organizationId })
        .where(this.sameCustomer(event))
        .returning({ id: billingEvents.id });
      if (!matched.some((item) => item.id === id)) throw this.handled();
      await this.logs.record(tx, {
        action: 'payment.matched',
        actorEmail: actor.email,
        target: cinema.name,
        details: { from: customerEmailOf(event) },
      });
    });

    // Read back in the order they came, with any that the last try left behind.
    const events = await this.db.client
      .select({ id: billingEvents.id })
      .from(billingEvents)
      .where(
        and(
          eq(billingEvents.organizationId, organizationId),
          isNull(billingEvents.processedAt),
          this.fromCustomer(event),
        ),
      )
      .orderBy(asc(billingEvents.createdAt));
    let failed = 0;
    for (const item of events) {
      if (!(await this.process(item.id))) failed += 1;
    }
    return { matched: events.length, failed };
  }

  async retry(id: string, actor: PlatformAdminContext): Promise<void> {
    const event = await this.waiting(id);
    if (!event.organizationId) {
      throw new CodedException(
        HttpStatus.CONFLICT,
        'payment_not_matched',
        'Match this to a cinema first',
      );
    }

    if (!(await this.process(id))) {
      throw new CodedException(
        HttpStatus.CONFLICT,
        'payment_failed_again',
        'This still can’t be used',
        { reason: (await this.waiting(id)).error },
      );
    }
    await this.logs.record(this.db.client, {
      action: 'payment.retried',
      actorEmail: actor.email,
      target: (await this.cinemas.get(event.organizationId)).name,
    });
  }

  async ignore(id: string, actor: PlatformAdminContext): Promise<void> {
    const event = await this.waiting(id);
    const target = event.organizationId
      ? (await this.cinemas.get(event.organizationId)).name
      : (customerEmailOf(event) ?? event.providerEventId);

    await this.db.client.transaction(async (tx) => {
      const ignored = await tx
        .update(billingEvents)
        .set({ processedAt: new Date() })
        .where(and(eq(billingEvents.id, id), isNull(billingEvents.processedAt)))
        .returning({ id: billingEvents.id });
      if (!ignored.length) throw this.handled();
      await this.logs.record(tx, {
        action: 'payment.ignored',
        actorEmail: actor.email,
        target,
      });
    });
  }

  private async process(id: string): Promise<boolean> {
    try {
      await this.billing.process(id);
      return true;
    } catch (error) {
      this.logger.error(`Billing event ${id} failed again: ${String(error)}`);
      await this.billing.giveUp(id);
      return false;
    }
  }

  private async waiting(id: string): Promise<BillingEvent> {
    const [event] = await this.db.client
      .select()
      .from(billingEvents)
      .where(eq(billingEvents.id, id));
    if (!event) throw new NotFoundException('Payment not found');
    if (event.processedAt) throw this.handled();
    return event;
  }

  private sameCustomer(event: BillingEvent): SQL | undefined {
    return and(
      isNull(billingEvents.organizationId),
      isNull(billingEvents.processedAt),
      this.fromCustomer(event),
    );
  }

  private fromCustomer({
    id,
    customerCode,
    subscriptionCode,
  }: BillingEvent): SQL | undefined {
    return or(
      eq(billingEvents.id, id),
      customerCode ? eq(billingEvents.customerCode, customerCode) : undefined,
      subscriptionCode
        ? eq(billingEvents.subscriptionCode, subscriptionCode)
        : undefined,
    );
  }

  private handled(): CodedException {
    return new CodedException(
      HttpStatus.CONFLICT,
      'payment_already_handled',
      'This has already been dealt with',
    );
  }
}
