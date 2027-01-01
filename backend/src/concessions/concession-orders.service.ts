import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  sql,
} from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import {
  concessionItems,
  concessionOrderItems,
  concessionOrders,
  organizations,
  payments,
  reservations,
} from '@src/db/schema';
import type {
  ConcessionItem,
  ConcessionOrder,
  Reservation,
} from '@src/db/schema/types';
import { ActivityService } from '@src/activity/activity.service';
import { CodedException } from '@src/common/errors';
import type {
  ConcessionLine,
  CounterSaleView,
  MembershipContext,
  PaginatedResult,
  ReservedConcessions,
  TenantContext,
  Transaction,
} from '@src/common/types';
import { ORDER_CODE_LENGTH, randomCode } from '@src/common/util';
import { assertLocationAccess } from '@src/locations/location-access';
import { PaymentsService } from '@src/payments/payments.service';
import { CounterSaleDto, ListCounterSalesQueryDto } from './dto/concession.dto';

const lineColumns = {
  itemId: concessionOrderItems.itemId,
  name: concessionOrderItems.name,
  price: concessionOrderItems.price,
  quantity: concessionOrderItems.quantity,
};

/** Snacks sold, with a reservation or on their own, and the stock they take. */
@Injectable()
export class ConcessionOrdersService {
  constructor(
    private readonly db: DbService,
    private readonly payments: PaymentsService,
    private readonly activity: ActivityService,
  ) {}

  /** Adds snacks to a reservation being made, in its transaction. */
  async addToReservation(
    tx: Transaction,
    ctx: TenantContext,
    reservation: Reservation,
    locationId: string,
    lines: ConcessionLine[] | undefined,
  ): Promise<ReservedConcessions | null> {
    if (!lines?.length) return null;

    const order = await this.insert(
      tx,
      ctx,
      {
        locationId,
        reservationId: reservation.id,
        currency: reservation.currency,
        createdByUserId: reservation.createdByUserId,
      },
      lines,
    );
    return this.forReservation(tx, order.reservationId!);
  }

  async forReservation(
    tx: Transaction,
    reservationId: string,
  ): Promise<ReservedConcessions | null> {
    const [order] = await tx
      .select({
        id: concessionOrders.id,
        total: concessionOrders.total,
        collectedAt: concessionOrders.collectedAt,
      })
      .from(concessionOrders)
      .where(eq(concessionOrders.reservationId, reservationId));
    if (!order) return null;

    const items = await tx
      .select(lineColumns)
      .from(concessionOrderItems)
      .where(eq(concessionOrderItems.orderId, order.id))
      .orderBy(asc(concessionOrderItems.name));
    return { ...order, items };
  }

  /** Puts back what reservations took, unless it was collected. Safe to repeat. */
  async release(tx: Transaction, reservationIds: string[]): Promise<void> {
    if (!reservationIds.length) return;

    const taken = await tx
      .select({
        id: concessionOrderItems.id,
        itemId: concessionOrderItems.itemId,
        quantity: concessionOrderItems.quantity,
      })
      .from(concessionOrderItems)
      .innerJoin(
        concessionOrders,
        eq(concessionOrders.id, concessionOrderItems.orderId),
      )
      .where(
        and(
          inArray(concessionOrders.reservationId, reservationIds),
          isNull(concessionOrders.collectedAt),
          eq(concessionOrderItems.isStockTaken, true),
        ),
      )
      // Always locked in the same order, so two bookings can't wait on each other.
      .orderBy(asc(concessionOrderItems.itemId));

    for (const { itemId, quantity } of taken) {
      if (!itemId) continue;
      await tx
        .update(concessionItems)
        .set({ stockCount: sql`${concessionItems.stockCount} + ${quantity}` })
        .where(eq(concessionItems.id, itemId));
    }
    if (taken.length) {
      await tx
        .update(concessionOrderItems)
        .set({ isStockTaken: false })
        .where(
          inArray(
            concessionOrderItems.id,
            taken.map(({ id }) => id),
          ),
        );
    }
  }

  /** A late payment: takes a lapsed reservation's snacks again, or throws concessions_unavailable. */
  async retake(tx: Transaction, reservationId: string): Promise<void> {
    const lines = await tx
      .select({
        id: concessionOrderItems.id,
        itemId: concessionOrderItems.itemId,
        quantity: concessionOrderItems.quantity,
        locationId: concessionOrders.locationId,
      })
      .from(concessionOrderItems)
      .innerJoin(
        concessionOrders,
        eq(concessionOrders.id, concessionOrderItems.orderId),
      )
      .where(eq(concessionOrders.reservationId, reservationId));
    if (!lines.length) return;

    const { counted } = await this.take(
      tx,
      lines[0].locationId,
      // An item removed from the menu matches nothing, so it counts as gone.
      lines.map(({ id, itemId, quantity }) => ({
        itemId: itemId ?? id,
        quantity,
      })),
    );
    const taken = lines.filter(({ itemId }) => counted.has(itemId!));
    if (taken.length) {
      await tx
        .update(concessionOrderItems)
        .set({ isStockTaken: true })
        .where(
          inArray(
            concessionOrderItems.id,
            taken.map(({ id }) => id),
          ),
        );
    }
  }

  /** Counter: snacks on their own, paid in cash or by POS and handed over at once. */
  async sell(
    ctx: TenantContext,
    membership: MembershipContext,
    userId: string,
    dto: CounterSaleDto,
  ): Promise<CounterSaleView> {
    assertLocationAccess(membership, dto.locationId);

    return this.db.withTenant(ctx, async (tx) => {
      const [org] = await tx
        .select({ currency: organizations.currency })
        .from(organizations)
        .where(eq(organizations.id, ctx.orgId));

      const order = await this.insert(
        tx,
        ctx,
        {
          locationId: dto.locationId,
          code: randomCode(ORDER_CODE_LENGTH),
          currency: org.currency,
          createdByUserId: userId,
          collectedAt: new Date(),
          collectedByUserId: userId,
        },
        dto.items,
      );
      await this.payments.recordOffline(tx, ctx, {
        intent: 'concession',
        concessionOrderId: order.id,
        method: dto.method,
        amount: order.total,
        currency: order.currency,
      });
      await this.activity.record(tx, ctx, {
        userId,
        action: 'concession.sold',
        entity: 'concession_order',
        entityId: order.id,
        locationId: order.locationId,
        metadata: {
          code: order.code,
          total: order.total,
          currency: order.currency,
          method: dto.method,
        },
      });
      return (await this.toViews(tx, [order]))[0];
    });
  }

  async list(
    ctx: TenantContext,
    membership: MembershipContext,
    query: ListCounterSalesQueryDto,
  ): Promise<PaginatedResult<CounterSaleView>> {
    assertLocationAccess(membership, query.locationId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = and(
      isNull(concessionOrders.reservationId),
      eq(concessionOrders.locationId, query.locationId),
      query.code ? eq(concessionOrders.code, query.code) : undefined,
    );

    return this.db.withTenant(ctx, async (tx) => {
      const orders = await tx
        .select()
        .from(concessionOrders)
        .where(where)
        .orderBy(desc(concessionOrders.createdAt), desc(concessionOrders.id))
        .limit(limit)
        .offset((page - 1) * limit);
      const [{ total }] = await tx
        .select({ total: count() })
        .from(concessionOrders)
        .where(where);

      return {
        data: await this.toViews(tx, orders),
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page < Math.ceil(total / limit),
          hasPrevPage: page > 1,
        },
      };
    });
  }

  async get(
    ctx: TenantContext,
    membership: MembershipContext,
    id: string,
  ): Promise<CounterSaleView> {
    return this.db.withTenant(ctx, async (tx) => {
      const order = await this.counterSale(tx, membership, id);
      return (await this.toViews(tx, [order]))[0];
    });
  }

  /** Full refund of a counter sale. What was handed over doesn't go back into stock. */
  async refund(
    ctx: TenantContext,
    membership: MembershipContext,
    userId: string,
    id: string,
    note?: string,
  ): Promise<CounterSaleView> {
    return this.db.withTenant(ctx, async (tx) => {
      const order = await this.counterSale(tx, membership, id);
      if (order.refundedAt) {
        throw new CodedException(
          HttpStatus.CONFLICT,
          'order_not_refundable',
          'This order is already refunded',
        );
      }

      const [payment] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(eq(payments.concessionOrderId, id));
      await this.payments.refund(
        ctx,
        { paymentId: payment.id, reason: 'requested', note, userId },
        tx,
      );
      const [refunded] = await tx
        .update(concessionOrders)
        .set({ refundedAt: new Date() })
        .where(eq(concessionOrders.id, id))
        .returning();
      await this.activity.record(tx, ctx, {
        userId,
        action: 'concession.refunded',
        entity: 'concession_order',
        entityId: id,
        locationId: order.locationId,
        metadata: {
          code: order.code,
          amount: order.total,
          currency: order.currency,
          ...(note && { note }),
        },
      });
      return (await this.toViews(tx, [refunded]))[0];
    });
  }

  /** Hands over a reservation's snacks, once. */
  async collect(
    ctx: TenantContext,
    membership: MembershipContext,
    userId: string,
    id: string,
  ): Promise<ReservedConcessions> {
    return this.db.withTenant(ctx, async (tx) => {
      // The reservation is locked before its order, as a refund does.
      const [reservation] = await tx
        .select({ id: reservations.id, status: reservations.status })
        .from(reservations)
        .innerJoin(
          concessionOrders,
          eq(concessionOrders.reservationId, reservations.id),
        )
        .where(eq(concessionOrders.id, id))
        .for('update', { of: reservations });
      if (!reservation) {
        throw new NotFoundException('Order not found');
      }

      const [order] = await tx
        .select()
        .from(concessionOrders)
        .where(eq(concessionOrders.id, id));
      assertLocationAccess(membership, order.locationId);

      if (reservation.status !== 'confirmed') {
        throw new CodedException(
          HttpStatus.CONFLICT,
          'order_not_collectable',
          `This reservation is ${reservation.status}`,
        );
      }
      if (order.collectedAt) {
        throw new CodedException(
          HttpStatus.CONFLICT,
          'order_already_collected',
          'These snacks were already collected',
          { collectedAt: order.collectedAt },
        );
      }

      await tx
        .update(concessionOrders)
        .set({ collectedAt: new Date(), collectedByUserId: userId })
        .where(eq(concessionOrders.id, id));
      return (await this.forReservation(tx, reservation.id))!;
    });
  }

  private async insert(
    tx: Transaction,
    ctx: TenantContext,
    values: Omit<
      typeof concessionOrders.$inferInsert,
      'organizationId' | 'livemode' | 'total'
    >,
    lines: ConcessionLine[],
  ): Promise<ConcessionOrder> {
    const tenant = { organizationId: ctx.orgId, livemode: ctx.livemode };
    const { items, counted } = await this.take(tx, values.locationId, lines);
    const priced = lines.map(({ itemId, quantity }) => {
      const { name, price } = items.get(itemId)!;
      return { itemId, name, price, quantity };
    });

    const [order] = await tx
      .insert(concessionOrders)
      .values({
        ...tenant,
        ...values,
        total: priced.reduce(
          (sum, { price, quantity }) => sum + price * quantity,
          0,
        ),
      })
      .returning();
    await tx.insert(concessionOrderItems).values(
      priced.map((line) => ({
        ...tenant,
        ...line,
        orderId: order.id,
        isStockTaken: counted.has(line.itemId),
      })),
    );
    return order;
  }

  /**
   * Takes everything or nothing. Each counted item is one conditional UPDATE, so the last one
   * can't be sold twice. Throws 409 concessions_unavailable, rolling back the caller's transaction.
   */
  private async take(
    tx: Transaction,
    locationId: string,
    lines: ConcessionLine[],
  ): Promise<{ items: Map<string, ConcessionItem>; counted: Set<string> }> {
    const rows = await tx
      .select()
      .from(concessionItems)
      .where(
        and(
          eq(concessionItems.locationId, locationId),
          inArray(
            concessionItems.id,
            lines.map(({ itemId }) => itemId),
          ),
        ),
      );
    const items = new Map(rows.map((item) => [item.id, item]));
    const counted = new Set<string>();
    const unavailable: string[] = [];

    // The same order as release().
    const sorted = [...lines].sort((a, b) => (a.itemId < b.itemId ? -1 : 1));
    for (const { itemId, quantity } of sorted) {
      const item = items.get(itemId);
      if (!item || item.isSoldOut) {
        unavailable.push(itemId);
        continue;
      }
      if (item.stockCount === null) continue;

      const [left] = await tx
        .update(concessionItems)
        .set({ stockCount: sql`${concessionItems.stockCount} - ${quantity}` })
        .where(
          and(
            eq(concessionItems.id, itemId),
            gte(concessionItems.stockCount, quantity),
          ),
        )
        .returning({ id: concessionItems.id });
      if (left) {
        counted.add(itemId);
      } else {
        unavailable.push(itemId);
      }
    }

    if (unavailable.length) {
      throw new CodedException(
        HttpStatus.CONFLICT,
        'concessions_unavailable',
        'One or more snacks are no longer available',
        { itemIds: unavailable },
      );
    }
    return { items, counted };
  }

  private async counterSale(
    tx: Transaction,
    membership: MembershipContext,
    id: string,
  ): Promise<ConcessionOrder> {
    const [order] = await tx
      .select()
      .from(concessionOrders)
      .where(
        and(
          eq(concessionOrders.id, id),
          isNull(concessionOrders.reservationId),
        ),
      )
      .for('update');

    if (!order) {
      throw new NotFoundException('Order not found');
    }
    assertLocationAccess(membership, order.locationId);
    return order;
  }

  private async toViews(
    tx: Transaction,
    orders: ConcessionOrder[],
  ): Promise<CounterSaleView[]> {
    if (!orders.length) return [];
    const ids = orders.map(({ id }) => id);

    const lines = await tx
      .select({ orderId: concessionOrderItems.orderId, ...lineColumns })
      .from(concessionOrderItems)
      .where(inArray(concessionOrderItems.orderId, ids))
      .orderBy(asc(concessionOrderItems.name));
    const paid = await tx
      .select({
        id: payments.id,
        method: payments.method,
        orderId: payments.concessionOrderId,
      })
      .from(payments)
      .where(inArray(payments.concessionOrderId, ids));

    const views: CounterSaleView[] = [];
    for (const order of orders) {
      const payment = paid.find(({ orderId }) => orderId === order.id)!;
      views.push({
        id: order.id,
        livemode: order.livemode,
        locationId: order.locationId,
        code: order.code,
        items: lines
          .filter(({ orderId }) => orderId === order.id)
          .map(({ itemId, name, price, quantity }) => ({
            itemId,
            name,
            price,
            quantity,
          })),
        total: order.total,
        currency: order.currency,
        method: payment.method,
        createdAt: order.createdAt,
        collectedAt: order.collectedAt,
        refundedAt: order.refundedAt,
        refund: order.refundedAt
          ? await this.payments.refundFor(tx, {
              id: order.id,
              paymentId: payment.id,
            })
          : null,
      });
    }
    return views;
  }
}
