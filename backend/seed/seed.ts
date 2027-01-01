import type { INestApplicationContext } from '@nestjs/common';
import { eq, inArray, sql } from 'drizzle-orm';
import { ApiKeysService } from '@src/api-keys/api-keys.service';
import { PasswordService } from '@src/common/helpers';
import type {
  MembershipContext,
  TenantContext,
  Transaction,
} from '@src/common/types';
import { ConcessionOrdersService } from '@src/concessions/concession-orders.service';
import { ConcessionsService } from '@src/concessions/concessions.service';
import { DAY_MS } from '@src/common/util';
import { DbService } from '@src/db/db.service';
import { memberships, organizations, showtimes, users } from '@src/db/schema';
import type { Role, SeatType, Showtime } from '@src/db/schema/types';
import { LocationsService } from '@src/locations/locations.service';
import { MoviesService } from '@src/movies/movies.service';
import { OrganizationsService } from '@src/organizations/organizations.service';
import { ReservationsService } from '@src/reservations/reservations.service';
import { ScreensService } from '@src/screens/screens.service';
import { ShowtimesService } from '@src/showtimes/showtimes.service';
import {
  CINEMA,
  CUSTOMERS,
  FILMS,
  LOCATIONS,
  MENU,
  PASSWORD,
  PEOPLE,
  PRICES,
  SEATS,
  TIMEZONE,
  UTC_OFFSET,
} from './data';
import { pickParties } from './parties';

const DAYS_AHEAD = 6;
/** Reports only count live sales. */
const HISTORY_DAYS = 10;
/**
 * A showtime can't be scheduled or sold in the past. Past ones, and today's, are booked this many
 * days late through the real services, then moved back.
 */
const SHIFT_DAYS = 21;
/** Under the database pool's limit. */
const CONCURRENCY = 8;
const REFUND_RATE = 0.03;
const SNACKS_RATE = 0.35;
/** People who only want snacks, at each location every day. */
const COUNTER_SALES_A_DAY = 5;

interface Seller {
  userId: string;
  membership: MembershipContext;
}

interface SeededScreen {
  id: string;
  locationId: string;
  times: string[];
  seatTypes: SeatType[];
  seller: Seller;
}

interface Slot {
  screen: SeededScreen;
  filmIndex: number;
  /** Days from today: 0 is today. */
  day: number;
  time: string;
}

const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)];

const inParallel = async <T>(items: T[], run: (item: T) => Promise<void>) => {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        await run(item);
      }
    }),
  );
};

const dateIn = (days: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(
    new Date(Date.now() + days * DAY_MS),
  );

/** How full a showing gets: evenings and weekends sell best, and later days have only just opened. */
const shareSold = ({ day, time }: Slot): number => {
  const weekday = new Date(dateIn(day)).getUTCDay();
  const isWeekend = [0, 5, 6].includes(weekday);
  const base = Number(time.slice(0, 2)) < 17 ? 0.17 : 0.28;
  const luck = 0.7 + Math.random() * 0.6;
  return base * (isWeekend ? 1.3 : 1) * luck * (day > 0 ? 0.3 : 1);
};

/** Deletes the sample cinema an earlier run made, with everything added to it since. */
const removeSample = async (db: DbService) => {
  const emails = Object.values(PEOPLE).map(({ email }) => email);
  const [previous] = await db.client
    .select({ orgId: memberships.organizationId })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(users.email, PEOPLE.owner.email));

  if (previous) {
    // First, because showtimes keep their movies and layouts from being deleted.
    for (const livemode of [true, false]) {
      await db.withTenant({ orgId: previous.orgId, livemode }, (tx) =>
        tx.delete(showtimes),
      );
    }
    await db.client
      .delete(organizations)
      .where(eq(organizations.id, previous.orgId));
  }
  await db.client.delete(users).where(inArray(users.email, emails));
};

const createCinema = async (app: INestApplicationContext) => {
  const passwordHash = await app.get(PasswordService).hash(PASSWORD);

  return app.get(DbService).client.transaction(async (tx) => {
    const addUser = async (person: { name: string; email: string }) => {
      const [user] = await tx
        .insert(users)
        .values({ ...person, passwordHash, emailVerifiedAt: new Date() })
        .returning();
      return user;
    };

    const owner = await addUser(PEOPLE.owner);
    const org = await app
      .get(OrganizationsService)
      .createWithOwner(tx, CINEMA, owner);
    const manager = await addUser(PEOPLE.manager);
    const staff = await addUser(PEOPLE.staff);

    return {
      orgId: org.id,
      ownerId: owner.id,
      managerId: manager.id,
      staffId: staff.id,
    };
  });
};

const createLocations = async (
  app: INestApplicationContext,
  cinema: Awaited<ReturnType<typeof createCinema>>,
  owner: MembershipContext,
): Promise<SeededScreen[]> => {
  const { orgId, managerId, staffId } = cinema;
  const ctx: TenantContext = { orgId, livemode: false };
  const screensService = app.get(ScreensService);
  const locationIds: string[] = [];
  const seeded: SeededScreen[] = [];

  const sellerAt = (locationId: string, role: Role, userId: string) => ({
    userId,
    membership: { orgId, role, locationIds: [locationId], isVerified: false },
  });

  for (const { screens, ...details } of LOCATIONS) {
    const location = await app
      .get(LocationsService)
      .create(ctx, owner, { ...details, timezone: TIMEZONE });
    const seller = locationIds.length
      ? sellerAt(location.id, 'manager', managerId)
      : sellerAt(location.id, 'staff', staffId);
    locationIds.push(location.id);

    for (const { layout, times, ...screenDetails } of screens) {
      const screen = await screensService.create(
        ctx,
        owner,
        location.id,
        screenDetails,
      );
      const { seats } = await screensService.saveLayout(ctx, owner, screen.id, {
        rows: layout.length,
        columns: layout[0].length,
        seats: layout.flatMap((cells, row) =>
          [...cells].flatMap((cell, column) =>
            SEATS[cell] ? [{ row, column, type: SEATS[cell] }] : [],
          ),
        ),
      });
      seeded.push({
        id: screen.id,
        locationId: location.id,
        times,
        seatTypes: [...new Set(seats.map(({ type }) => type))],
        seller,
      });
    }
  }

  await app
    .get(DbService)
    .client.insert(memberships)
    .values([
      {
        userId: managerId,
        organizationId: orgId,
        role: 'manager',
        locationIds,
      },
      {
        userId: staffId,
        organizationId: orgId,
        role: 'staff',
        locationIds: locationIds.slice(0, 1),
      },
    ]);
  return seeded;
};

const programme = (screens: SeededScreen[], fromDay: number): Slot[] =>
  Array.from(
    { length: DAYS_AHEAD - fromDay + 1 },
    (_, index) => fromDay + index,
  ).flatMap((day) =>
    screens.flatMap((screen, screenIndex) =>
      screen.times.map((time, timeIndex) => ({
        screen,
        day,
        time,
        filmIndex: (day - fromDay + screenIndex * 2 + timeIndex) % FILMS.length,
      })),
    ),
  );

/** Moves the showtimes booked late back to their day, and dates each sale just before its showing. */
const moveIntoPlace = async (tx: Transaction, historyDays: number) => {
  await tx.execute(sql`
    update showtimes set
      starts_at = starts_at - make_interval(days => ${SHIFT_DAYS}),
      ends_at = ends_at - make_interval(days => ${SHIFT_DAYS}),
      cleanup_ends_at = cleanup_ends_at - make_interval(days => ${SHIFT_DAYS})
    where starts_at > now() + make_interval(days => ${DAYS_AHEAD + 1})`);
  await tx.execute(sql`
    update showtimes set
      created_at = least(starts_at, now()) - interval '7 days',
      published_at = case when published_at is not null
        then least(starts_at, now()) - interval '7 days' end`);
  await tx.execute(sql`
    update reservations r set
      created_at = sale.sold_at,
      confirmed_at = sale.sold_at,
      refunded_at = case when r.refunded_at is not null
        then least(sale.sold_at + interval '10 minutes', now()) end
    from (
      select r.id,
        least(s.starts_at, now()) - random() * interval '90 minutes' as sold_at
      from reservations r join showtimes s on s.id = r.showtime_id
    ) sale
    where sale.id = r.id`);
  await tx.execute(sql`
    update concession_orders o set
      created_at = sale.sold_at, collected_at = sale.sold_at
    from (
      select id, least(now(), (
        (now() at time zone ${TIMEZONE})::date
          - floor(random() * ${historyDays + 1})::int
          + interval '11 hours' + random() * interval '10 hours'
      ) at time zone ${TIMEZONE}) as sold_at
      from concession_orders where reservation_id is null
    ) sale
    where sale.id = o.id`);
  await tx.execute(sql`
    update payments p set created_at = o.created_at, paid_at = o.created_at
    from concession_orders o where o.id = p.concession_order_id`);
  await tx.execute(sql`
    update activity_logs a set created_at = o.created_at
    from concession_orders o where o.id = a.entity_id`);
  await tx.execute(sql`
    update payments p set created_at = r.created_at, paid_at = r.created_at
    from reservations r where r.id = p.reservation_id`);
  await tx.execute(sql`
    update refunds f set created_at = r.refunded_at, updated_at = r.refunded_at
    from reservations r where r.id = f.reservation_id`);
  await tx.execute(sql`
    update activity_logs a set created_at =
      case a.action when 'reservation.refunded' then r.refunded_at else r.created_at end
    from reservations r where r.id = a.entity_id`);
  await tx.execute(sql`
    update tickets t set created_at = r.created_at
    from reservations r where r.id = t.reservation_id`);
  // Nearly everyone turns up, a few minutes before the film.
  await tx.execute(sql`
    update tickets t set
      checked_in_at = greatest(r.created_at, s.starts_at - random() * interval '20 minutes'),
      checked_in_by_user_id = r.created_by_user_id
    from reservations r join showtimes s on s.id = r.showtime_id
    where r.id = t.reservation_id and r.status = 'confirmed'
      and s.starts_at <= now() and random() < 0.92`);
  // Snacks are collected on the way in.
  await tx.execute(sql`
    update concession_orders o set
      created_at = r.created_at,
      collected_at = (select min(checked_in_at) from tickets where reservation_id = r.id),
      collected_by_user_id = r.created_by_user_id
    from reservations r where r.id = o.reservation_id`);
  await tx.execute(sql`
    update usage_counters set value =
      (select count(*) from tickets where created_at >= period_start)
    where current_setting('app.livemode')::boolean`);
};

const pickSnacks = (itemIds: string[]) => {
  const first = pick(itemIds);
  const second = pick(itemIds);
  return [...new Set([first, second])].map((itemId) => ({
    itemId,
    quantity: Math.random() < 0.3 ? 2 : 1,
  }));
};

const fillMode = async (
  app: INestApplicationContext,
  ctx: TenantContext,
  screens: SeededScreen[],
  owner: MembershipContext,
  managerId: string,
  historyDays: number,
) => {
  const showtimesService = app.get(ShowtimesService);
  const reservations = app.get(ReservationsService);

  const concessions = app.get(ConcessionsService);
  const menus = new Map<string, string[]>();
  for (const locationId of new Set(screens.map((s) => s.locationId))) {
    const ids: string[] = [];
    for (const { name, category, price, ...rest } of MENU) {
      const item = await concessions.create(ctx, owner, {
        locationId,
        name,
        category,
        price,
        description: 'description' in rest ? rest.description : null,
      });
      ids.push(item.id);
    }
    menus.set(locationId, ids);
  }

  const movieIds: string[] = [];
  for (const film of FILMS) {
    const movie = await app.get(MoviesService).create(ctx, film);
    movieIds.push(movie.id);
  }

  await inParallel(programme(screens, -historyDays), async (slot) => {
    const { screen, day, time, filmIndex } = slot;
    const date = dateIn(day > 0 ? day : day + SHIFT_DAYS);
    const showtime: Showtime = await showtimesService.create(ctx, owner, {
      screenId: screen.id,
      movieId: movieIds[filmIndex],
      startsAt: new Date(`${date}T${time}:00${UTC_OFFSET}`),
      prices: Object.fromEntries(
        screen.seatTypes.map((type) => [type, PRICES[type]]),
      ),
    });
    // The last day is still being planned.
    if (day === DAYS_AHEAD) return;

    await showtimesService.publish(ctx, owner, showtime.id);
    const { seats } = await showtimesService.seatMap(ctx, showtime.id);
    const { userId, membership } = screen.seller;

    for (const seatIds of pickParties(seats, shareSold(slot))) {
      const sale = await reservations.sell(ctx, membership, userId, {
        showtimeId: showtime.id,
        seatIds,
        method: pick(['cash', 'pos']),
        ...(Math.random() < SNACKS_RATE && {
          concessions: pickSnacks(menus.get(screen.locationId)!),
        }),
        ...(Math.random() < 0.4 && { customer: { name: pick(CUSTOMERS) } }),
      });
      if (Math.random() < REFUND_RATE) {
        await reservations.refund(ctx, sale.id, {
          reason: 'requested',
          userId: managerId,
        });
      }
    }
  });

  for (const [locationId, itemIds] of menus) {
    const { seller } = screens.find((s) => s.locationId === locationId)!;
    const sales = COUNTER_SALES_A_DAY * (historyDays + 1);
    await inParallel(
      Array.from({ length: sales }, (_, i) => i + 1),
      async () => {
        await app
          .get(ConcessionOrdersService)
          .sell(ctx, seller.membership, seller.userId, {
            locationId,
            items: pickSnacks(itemIds),
            method: pick(['cash', 'pos']),
          });
      },
    );

    // Counted only now, so the sample sales don't run it down.
    for (const [index, item] of MENU.entries()) {
      if (!('stock' in item)) continue;
      await concessions.updateStock(ctx, owner, itemIds[index], {
        stockCount: item.stock,
        previousStockCount: null,
      });
    }
  }

  await app
    .get(DbService)
    .withTenant(ctx, (tx) => moveIntoPlace(tx, historyDays));
};

export const seed = async (
  app: INestApplicationContext,
  historyDays = HISTORY_DAYS,
) => {
  await removeSample(app.get(DbService));

  const cinema = await createCinema(app);
  const { orgId, ownerId, managerId } = cinema;
  const owner: MembershipContext = {
    orgId,
    role: 'owner',
    locationIds: [],
    isVerified: false,
  };
  const screens = await createLocations(app, cinema, owner);
  const fill = (livemode: boolean, days: number) =>
    fillMode(app, { orgId, livemode }, screens, owner, managerId, days);
  await fill(false, 0);
  await fill(true, historyDays);

  const apiKeys = app.get(ApiKeysService);
  const ctx: TenantContext = { orgId, livemode: false };
  const publishable = await apiKeys.create(ctx, ownerId, 'publishable');
  const secret = await apiKeys.create(ctx, ownerId, 'secret');
  return { publishableKey: publishable.key, secretKey: secret.key };
};
