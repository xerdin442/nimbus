import {
  boolean,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { createdAt, id, timestamps } from './columns';

/**
 * The people who run Nimbus itself. Nothing here links to `users`: a cinema account and platform
 * access are separate, even for the same email. Global tables: no RLS.
 */
export const platformAdmins = pgTable(
  'platform_admins',
  {
    id: id(),
    email: text('email').notNull().unique(),
    /** Set at startup from NIMBUS_SUPER_ADMIN_EMAIL. */
    isSuperAdmin: boolean('is_super_admin').notNull().default(false),
    /** Can't ask for a sign-in code. Also set on strangers' emails that kept guessing. */
    isBlocked: boolean('is_blocked').notNull().default(false),
    blockedAt: timestamp('blocked_at', { withTimezone: true }),
    /** Null once they join, and for blocked strangers. */
    inviteExpiresAt: timestamp('invite_expires_at', { withTimezone: true }),
    /** Their first sign-in. */
    joinedAt: timestamp('joined_at', { withTimezone: true }),
    lastSignInAt: timestamp('last_sign_in_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('platform_admins_one_super_admin')
      .on(table.isSuperAdmin)
      .where(sql`${table.isSuperAdmin}`),
  ],
);

export const platformSessions = pgTable(
  'platform_sessions',
  {
    id: id(),
    adminId: uuid('admin_id')
      .notNull()
      .references(() => platformAdmins.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    userAgent: text('user_agent'),
    ipAddress: text('ip_address'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('platform_sessions_admin_id_idx').on(table.adminId),
    index('platform_sessions_expires_at_idx').on(table.expiresAt),
  ],
);

export const platformActionEnum = pgEnum('platform_action', [
  'admin.invited',
  'admin.joined',
  'admin.removed',
  'admin.blocked',
  'admin.unblocked',
]);

/** Who did what. Emails are copied in, so a line still reads right after its admin is removed. */
export const platformLogs = pgTable(
  'platform_logs',
  {
    id: id(),
    action: platformActionEnum('action').notNull(),
    /** Null when Nimbus did it by itself. */
    actorEmail: text('actor_email'),
    /** What it was done to, such as an admin's email. */
    target: text('target').notNull(),
    createdAt: createdAt(),
  },
  (table) => [index('platform_logs_created_at_idx').on(table.createdAt)],
);

export type PlatformAdmin = typeof platformAdmins.$inferSelect;
export type PlatformLog = typeof platformLogs.$inferSelect;
export type PlatformAction = PlatformLog['action'];
