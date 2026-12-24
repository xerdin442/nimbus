import { index, jsonb, pgTable, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, livemode } from './columns';
import { organizationId } from './organizations';
import { locations } from './locations';
import { users } from './users';
import { activityActionEnum, activityEntityEnum } from './enums';

/**
 * Per mode. Who did what: staff actions only, never automatic ones. A row is written in the
 * transaction of the action it describes, so neither exists without the other.
 */
export const activityLogs = pgTable(
  'activity_logs',
  {
    id: id(),
    organizationId: organizationId(),
    livemode: livemode(),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    action: activityActionEnum('action').notNull(),
    entity: activityEntityEnum('entity').notNull(),
    /** Null when one action covers many rows, e.g. a bulk email retry. */
    entityId: uuid('entity_id'),
    /** Null for org-wide actions, which location-scoped managers don't see. */
    locationId: uuid('location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: createdAt(),
  },
  (table) => [
    index('activity_logs_recent_idx').on(
      table.organizationId,
      table.livemode,
      table.createdAt,
    ),
  ],
);
