import { Injectable } from '@nestjs/common';
import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  lt,
  lte,
  ne,
  type SQL,
} from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { activityLogs, users } from '@src/db/schema';
import type {
  ActivityEntry,
  ActivityView,
  MembershipContext,
  PaginatedResult,
  TenantContext,
  Transaction,
} from '@src/common/types';
import { EntitlementsService } from '@src/entitlements/entitlements.service';
import { assertLocationAccess } from '@src/locations/location-access';
import { DAY_MS } from '@src/common/util';
import { ListActivityQueryDto } from './dto/activity.dto';

/**
 * Rows past the plan's retention are hidden at once but deleted this much later, so an org whose
 * plan lapsed (a failed card, say) gets its history back when it resubscribes.
 */
const PURGE_GRACE_DAYS = 30;

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

@Injectable()
export class ActivityService {
  constructor(
    private readonly db: DbService,
    private readonly entitlements: EntitlementsService,
  ) {}

  /** Call inside the action's own transaction: the log commits or rolls back with it. */
  async record(
    tx: Transaction,
    ctx: TenantContext,
    entry: ActivityEntry,
  ): Promise<void> {
    await tx.insert(activityLogs).values({
      organizationId: ctx.orgId,
      livemode: ctx.livemode,
      ...entry,
    });
  }

  /**
   * Newest first, limited to the plan's retention. Location-scoped managers see actions at their
   * own locations only; API key actions are shown to owners, like the keys themselves.
   */
  async list(
    ctx: TenantContext,
    membership: MembershipContext,
    query: ListActivityQueryDto,
  ): Promise<PaginatedResult<ActivityView>> {
    if (query.locationId) {
      assertLocationAccess(membership, query.locationId);
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const retentionDays = await this.entitlements.get(
      ctx.orgId,
      'activity_logs.retention_days',
    );

    const filters: (SQL | undefined)[] = [
      gte(activityLogs.createdAt, daysAgo(retentionDays)),
      query.action ? eq(activityLogs.action, query.action) : undefined,
      query.userId ? eq(activityLogs.userId, query.userId) : undefined,
      query.locationId
        ? eq(activityLogs.locationId, query.locationId)
        : undefined,
      membership.locationIds.length
        ? inArray(activityLogs.locationId, membership.locationIds)
        : undefined,
      membership.role !== 'owner'
        ? ne(activityLogs.entity, 'api_key')
        : undefined,
      query.startDate
        ? gte(activityLogs.createdAt, query.startDate)
        : undefined,
      query.endDate ? lte(activityLogs.createdAt, query.endDate) : undefined,
    ];
    const where = and(...filters);

    const [rows, [{ total }]] = await this.db.withTenant(ctx, (tx) =>
      Promise.all([
        tx
          .select({
            id: activityLogs.id,
            action: activityLogs.action,
            entity: activityLogs.entity,
            entityId: activityLogs.entityId,
            locationId: activityLogs.locationId,
            metadata: activityLogs.metadata,
            createdAt: activityLogs.createdAt,
            user: { id: users.id, name: users.name, email: users.email },
          })
          .from(activityLogs)
          .leftJoin(users, eq(users.id, activityLogs.userId))
          .where(where)
          .orderBy(desc(activityLogs.createdAt), desc(activityLogs.id))
          .limit(limit)
          .offset((page - 1) * limit),
        tx.select({ total: count() }).from(activityLogs).where(where),
      ]),
    );

    return {
      data: rows,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1,
      },
    };
  }

  /** RLS blocks a cross-tenant delete, so each org is purged in its own context, per mode. */
  async purgeExpired(): Promise<number> {
    let purged = 0;
    for await (const orgId of this.db.orgIds()) {
      purged += await this.purgeOrg(orgId);
    }
    return purged;
  }

  private async purgeOrg(orgId: string): Promise<number> {
    const retentionDays = await this.entitlements.get(
      orgId,
      'activity_logs.retention_days',
    );
    const cutoff = daysAgo(retentionDays + PURGE_GRACE_DAYS);

    let purged = 0;
    for (const livemode of [true, false]) {
      const result = await this.db.withTenant({ orgId, livemode }, (tx) =>
        tx.delete(activityLogs).where(lt(activityLogs.createdAt, cutoff)),
      );
      purged += result.rowCount ?? 0;
    }
    return purged;
  }
}
