import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { id, livemode, timestamps } from './columns';
import { concessionCategoryEnum } from './enums';
import { locations } from './locations';
import { organizationId } from './organizations';
import { reservations } from './reservations';
import { users } from './users';

/** Per mode. What a location's counter sells. */
export const concessionItems = pgTable(
  'concession_items',
  {
    id: id(),
    organizationId: organizationId(),
    livemode: livemode(),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    /** In Cloudinary. */
    imagePublicId: text('image_public_id'),
    category: concessionCategoryEnum('category').notNull(),
    price: integer('price').notNull(),
    /** How many are left to sell. Null when the cinema doesn't count it. */
    stockCount: integer('stock_count'),
    isSoldOut: boolean('is_sold_out').notNull().default(false),
    ...timestamps,
  },
  (table) => [
    index('concession_items_location_id_idx').on(table.locationId),
    check('concession_items_stock_count_check', sql`${table.stockCount} >= 0`),
  ],
);

/** Per mode. Snacks added to a reservation, or sold on their own at the counter. */
export const concessionOrders = pgTable(
  'concession_orders',
  {
    id: id(),
    organizationId: organizationId(),
    livemode: livemode(),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    /** Null for a counter sale. Otherwise the reservation decides if it's paid, cancelled or refunded. */
    reservationId: uuid('reservation_id').references(() => reservations.id, {
      onDelete: 'cascade',
    }),
    /** Counter sales only: a reservation's snacks are found by its own code. */
    code: text('code'),
    total: integer('total').notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    collectedAt: timestamp('collected_at', { withTimezone: true }),
    collectedByUserId: uuid('collected_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    /** Counter sales only. */
    refundedAt: timestamp('refunded_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('concession_orders_reservation_id_unique').on(
      table.reservationId,
    ),
    uniqueIndex('concession_orders_organization_id_code_unique').on(
      table.organizationId,
      table.code,
    ),
    index('concession_orders_location_id_created_at_idx').on(
      table.locationId,
      table.createdAt,
    ),
    check(
      'concession_orders_code_check',
      sql`(${table.reservationId} is null) = (${table.code} is not null)`,
    ),
  ],
);

/** Per mode. Names and prices as they were at the time of sale. */
export const concessionOrderItems = pgTable(
  'concession_order_items',
  {
    id: id(),
    organizationId: organizationId(),
    livemode: livemode(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => concessionOrders.id, { onDelete: 'cascade' }),
    /** Null once the item is removed from the menu. */
    itemId: uuid('item_id').references(() => concessionItems.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    price: integer('price').notNull(),
    quantity: integer('quantity').notNull(),
    /** These came out of the item's stock count and haven't gone back. */
    isStockTaken: boolean('is_stock_taken').notNull().default(false),
  },
  (table) => [
    index('concession_order_items_order_id_idx').on(table.orderId),
    index('concession_order_items_item_id_idx').on(table.itemId),
  ],
);
