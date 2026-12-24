import { Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { apiKeys } from '@src/db/schema';
import type { ApiKey, ApiKeyType } from '@src/db/schema/types';
import type { ApiKeyView, TenantContext, Transaction } from '@src/common/types';
import { EncryptionService } from '@src/common/helpers';
import { randomAlphanumeric } from '@src/common/util';
import { ActivityService } from '@src/activity/activity.service';
import { EntitlementsService } from '@src/entitlements/entitlements.service';

export const generateApiKey = (type: ApiKeyType, livemode: boolean) =>
  `${type === 'publishable' ? 'pk' : 'sk'}_${livemode ? 'live' : 'test'}_${randomAlphanumeric(32)}`;

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly db: DbService,
    private readonly encryption: EncryptionService,
    private readonly entitlements: EntitlementsService,
    private readonly activity: ActivityService,
  ) {}

  async list(ctx: TenantContext): Promise<ApiKeyView[]> {
    const rows = await this.db.client
      .select()
      .from(apiKeys)
      .where(
        and(
          eq(apiKeys.organizationId, ctx.orgId),
          eq(apiKeys.livemode, ctx.livemode),
        ),
      )
      .orderBy(desc(apiKeys.createdAt));

    return rows.map((row) => this.toView(row));
  }

  async create(ctx: TenantContext, userId: string, type: ApiKeyType) {
    return this.db.withTenant(ctx, async (tx) => {
      await this.entitlements.assertWithinLimit(
        tx,
        ctx.orgId,
        ctx.livemode ? 'api_keys.live.max' : 'api_keys.test.max',
        (t) => this.countActive(t, ctx),
      );

      const created = await this.insertKey(tx, ctx, userId, type);
      await this.activity.record(tx, ctx, {
        userId,
        action: 'api_key.created',
        entity: 'api_key',
        entityId: created.id,
        metadata: { type, last4: created.last4 },
      });
      return created;
    });
  }

  async roll(ctx: TenantContext, userId: string, id: string) {
    return this.db.withTenant(ctx, async (tx) => {
      const [old] = await tx
        .update(apiKeys)
        .set({ revokedAt: new Date() })
        .where(this.activeKey(ctx, id))
        .returning();

      if (!old) {
        throw new NotFoundException('Active API key not found');
      }

      const created = await this.insertKey(tx, ctx, userId, old.type);
      await this.activity.record(tx, ctx, {
        userId,
        action: 'api_key.rolled',
        entity: 'api_key',
        entityId: created.id,
        metadata: {
          type: old.type,
          last4: created.last4,
          replacedLast4: old.last4,
        },
      });
      return created;
    });
  }

  async revoke(
    ctx: TenantContext,
    userId: string,
    id: string,
  ): Promise<ApiKeyView> {
    return this.db.withTenant(ctx, async (tx) => {
      const [revoked] = await tx
        .update(apiKeys)
        .set({ revokedAt: new Date() })
        .where(this.activeKey(ctx, id))
        .returning();

      if (!revoked) {
        throw new NotFoundException('Active API key not found');
      }

      await this.activity.record(tx, ctx, {
        userId,
        action: 'api_key.revoked',
        entity: 'api_key',
        entityId: revoked.id,
        metadata: { type: revoked.type, last4: revoked.last4 },
      });
      return this.toView(revoked);
    });
  }

  private async insertKey(
    tx: Transaction,
    ctx: TenantContext,
    userId: string,
    type: ApiKeyType,
  ) {
    const key = generateApiKey(type, ctx.livemode);

    const [row] = await tx
      .insert(apiKeys)
      .values({
        organizationId: ctx.orgId,
        type,
        livemode: ctx.livemode,
        prefix: key.slice(0, 12),
        last4: key.slice(-4),
        keyHash: this.encryption.hash(key),
        createdByUserId: userId,
      })
      .returning();

    return { ...this.toView(row), key };
  }

  private async countActive(tx: Transaction, ctx: TenantContext) {
    const [{ total }] = await tx
      .select({ total: count() })
      .from(apiKeys)
      .where(
        and(
          eq(apiKeys.organizationId, ctx.orgId),
          eq(apiKeys.livemode, ctx.livemode),
          isNull(apiKeys.revokedAt),
        ),
      );
    return total;
  }

  private activeKey(ctx: TenantContext, id: string) {
    return and(
      eq(apiKeys.id, id),
      eq(apiKeys.organizationId, ctx.orgId),
      eq(apiKeys.livemode, ctx.livemode),
      isNull(apiKeys.revokedAt),
    );
  }

  private toView(row: ApiKey): ApiKeyView {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { keyHash, organizationId, ...view } = row;
    return view;
  }
}
