import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { concessionItems, locations, organizations } from '@src/db/schema';
import type { ConcessionItem } from '@src/db/schema/types';
import { CodedException } from '@src/common/errors';
import type {
  ConcessionItemView,
  MembershipContext,
  PublicConcessionItem,
  TenantContext,
  Transaction,
} from '@src/common/types';
import { assertLocationAccess } from '@src/locations/location-access';
import {
  CreateConcessionItemDto,
  UpdateConcessionItemDto,
  UpdateStockDto,
} from './dto/concession.dto';

/** Each location's menu. Orders are in ConcessionOrdersService. */
@Injectable()
export class ConcessionsService {
  constructor(private readonly db: DbService) {}

  async list(
    ctx: TenantContext,
    locationId: string,
    membership?: MembershipContext,
  ): Promise<ConcessionItemView[]> {
    if (membership) {
      assertLocationAccess(membership, locationId);
    }

    return this.db.withTenant(ctx, async (tx) => {
      await this.assertLocation(tx, locationId);
      const currency = await this.currency(tx, ctx);
      const items = await tx
        .select()
        .from(concessionItems)
        .where(eq(concessionItems.locationId, locationId))
        .orderBy(asc(concessionItems.category), asc(concessionItems.name));
      return items.map((item) => this.toView(item, currency));
    });
  }

  async listPublic(
    ctx: TenantContext,
    locationId: string,
  ): Promise<PublicConcessionItem[]> {
    const items = await this.list(ctx, locationId);
    return items.map(
      ({ id, name, description, category, price, currency, available }) => ({
        id,
        name,
        description,
        category,
        price,
        currency,
        available,
      }),
    );
  }

  async create(
    ctx: TenantContext,
    membership: MembershipContext,
    dto: CreateConcessionItemDto,
  ): Promise<ConcessionItemView> {
    assertLocationAccess(membership, dto.locationId);

    return this.db.withTenant(ctx, async (tx) => {
      await this.assertLocation(tx, dto.locationId);
      const [item] = await tx
        .insert(concessionItems)
        .values({ organizationId: ctx.orgId, livemode: ctx.livemode, ...dto })
        .returning();
      return this.toView(item, await this.currency(tx, ctx));
    });
  }

  async update(
    ctx: TenantContext,
    membership: MembershipContext,
    id: string,
    dto: UpdateConcessionItemDto,
  ): Promise<ConcessionItemView> {
    return this.db.withTenant(ctx, async (tx) => {
      await this.load(tx, membership, id);
      const [item] = await tx
        .update(concessionItems)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(concessionItems.id, id))
        .returning();
      return this.toView(item, await this.currency(tx, ctx));
    });
  }

  /** Any role at the location. Sales lower the count too, so a stale edit is refused. */
  async updateStock(
    ctx: TenantContext,
    membership: MembershipContext,
    id: string,
    dto: UpdateStockDto,
  ): Promise<ConcessionItemView> {
    return this.db.withTenant(ctx, async (tx) => {
      const item = await this.load(tx, membership, id);

      if (
        dto.stockCount !== undefined &&
        item.stockCount !== (dto.previousStockCount ?? null)
      ) {
        throw new CodedException(
          HttpStatus.CONFLICT,
          'stock_changed',
          'The stock count changed while you were editing it',
          { stockCount: item.stockCount },
        );
      }

      const [updated] = await tx
        .update(concessionItems)
        .set({
          stockCount: dto.stockCount,
          isSoldOut: dto.isSoldOut,
          updatedAt: new Date(),
        })
        .where(eq(concessionItems.id, id))
        .returning();
      return this.toView(updated, await this.currency(tx, ctx));
    });
  }

  /** Past orders keep the item's name and price. */
  async remove(
    ctx: TenantContext,
    membership: MembershipContext,
    id: string,
  ): Promise<void> {
    await this.db.withTenant(ctx, async (tx) => {
      await this.load(tx, membership, id);
      await tx.delete(concessionItems).where(eq(concessionItems.id, id));
    });
  }

  private async load(
    tx: Transaction,
    membership: MembershipContext,
    id: string,
  ): Promise<ConcessionItem> {
    const [item] = await tx
      .select()
      .from(concessionItems)
      .where(eq(concessionItems.id, id))
      .for('update');

    if (!item) {
      throw new NotFoundException('Menu item not found');
    }
    assertLocationAccess(membership, item.locationId);
    return item;
  }

  private async assertLocation(tx: Transaction, id: string): Promise<void> {
    const [location] = await tx
      .select({ id: locations.id })
      .from(locations)
      .where(and(eq(locations.id, id), sql`${locations.archivedAt} is null`));

    if (!location) {
      throw new NotFoundException('Location not found');
    }
  }

  private async currency(tx: Transaction, ctx: TenantContext): Promise<string> {
    const [org] = await tx
      .select({ currency: organizations.currency })
      .from(organizations)
      .where(eq(organizations.id, ctx.orgId));
    return org.currency;
  }

  private toView(item: ConcessionItem, currency: string): ConcessionItemView {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { organizationId, livemode, ...rest } = item;
    return {
      ...rest,
      currency,
      available: !item.isSoldOut && item.stockCount !== 0,
    };
  }
}
