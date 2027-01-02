import { hash } from '@/lib/movies';
import { addDays, localDate, zonedTime } from '@/lib/schedule';
import {
  CONCESSION_CATEGORIES,
  type ConcessionInput,
  type ConcessionItem,
  type ConcessionLine,
  type CounterSale,
  type CounterSaleInput,
  type Location,
  type Mode,
  type SoldConcession,
  type StockInput,
} from '@/lib/types';
import { requireSales } from './billing';
import {
  findLocation,
  id,
  MockError,
  notFound,
  now,
  organizationOf,
  pageOf,
  requireManager,
  type Route,
  type SignedInContext,
} from './context';
import type { MockData } from './data';
import { codeFor, refundOf } from './reservations';
import type { MockShowtime } from './showtimes';

export type MockConcession = Omit<ConcessionItem, 'currency' | 'available'> & {
  organizationId: string;
  mode: Mode;
};

/** Only these have sample snacks. Anywhere someone adds starts with an empty menu. */
const SAMPLE_LOCATIONS = ['loc-lekki', 'loc-surulere'];
const DAYS_LISTED = 14;
const MINUTE_MS = 60_000;

const MENU: (Pick<ConcessionItem, 'name' | 'category' | 'price'> & {
  slug: string;
  description?: string;
  stock?: number;
  hasPicture?: false;
})[] = [
  {
    slug: 'regular-popcorn',
    name: 'Regular popcorn',
    category: 'popcorn',
    price: 200_000,
  },
  {
    slug: 'large-popcorn',
    name: 'Large popcorn',
    category: 'popcorn',
    price: 300_000,
    description: 'Salted, sweet or half and half',
  },
  {
    slug: 'bottled-water',
    name: 'Bottled water',
    category: 'drinks',
    price: 50_000,
  },
  {
    slug: 'fountain-drink',
    name: 'Fountain drink',
    category: 'drinks',
    price: 150_000,
  },
  {
    slug: 'zobo',
    name: 'Zobo',
    category: 'drinks',
    price: 120_000,
    description: 'Chilled hibiscus with ginger',
    stock: 34,
  },
  {
    slug: 'hot-dog',
    name: 'Hot dog',
    category: 'snacks',
    price: 250_000,
    stock: 18,
  },
  {
    slug: 'chin-chin',
    name: 'Chin chin',
    category: 'snacks',
    price: 100_000,
    stock: 42,
    hasPicture: false,
  },
  {
    slug: 'ice-cream-tub',
    name: 'Ice cream tub',
    category: 'snacks',
    price: 220_000,
    stock: 3,
  },
  {
    slug: 'date-night',
    name: 'Date night',
    category: 'combos',
    price: 650_000,
    description: 'Large popcorn and two fountain drinks',
  },
];

const itemId = (mode: Mode, locationId: string, slug: string) =>
  `snack-${mode}-${locationId}-${slug}`;

export const seedMenu = (organizationId: string): MockConcession[] =>
  SAMPLE_LOCATIONS.flatMap((locationId) =>
    (['live', 'test'] as const).flatMap((mode) =>
      MENU.map(
        ({
          slug,
          stock = null,
          description = null,
          hasPicture = true,
          ...item
        }) => ({
          ...item,
          id: itemId(mode, locationId, slug),
          organizationId,
          mode,
          locationId,
          description,
          imageUrl: hasPicture ? `/demo-menu/${slug}.svg` : null,
          stockCount: stock,
          isSoldOut: false,
        }),
      ),
    ),
  );

/** One or two things off the sample menu, the same for a seed every time. */
const pickSnacks = (
  seed: string,
  mode: Mode,
  locationId: string,
  most: number,
): SoldConcession[] => {
  const first = hash(`snack ${seed}`) % MENU.length;
  const second = hash(`and ${seed}`) % MENU.length;
  return [...new Set([first, second])].map((index, turn) => {
    const { slug, name, price } = MENU[index];
    return {
      itemId: itemId(mode, locationId, slug),
      name,
      price,
      quantity: turn === 0 ? 1 + (hash(`count ${seed}`) % most) : 1,
    };
  });
};

/** What a sample booking added. About one in three did. */
export const sampleSnacks = (
  { mode, locationId }: MockShowtime,
  reservationId: string,
  party: number,
): SoldConcession[] =>
  SAMPLE_LOCATIONS.includes(locationId) &&
  hash(`hungry ${reservationId}`) % 3 === 0
    ? pickSnacks(reservationId, mode, locationId, party)
    : [];

const totalOf = (items: SoldConcession[]) =>
  items.reduce((sum, { price, quantity }) => sum + price * quantity, 0);

/** Snacks-only sales on the days given, oldest first. */
export const counterSalesFor = (
  data: MockData,
  location: Location,
  mode: Mode,
  { startDate, endDate }: { startDate: string; endDate: string },
): CounterSale[] => {
  const { currency } = data.organizations.find(
    (item) =>
      item.id ===
      data.locations.find(({ id }) => id === location.id)!.organizationId,
  )!;
  const samples: CounterSale[] = [];
  const today = localDate(location.timezone, new Date());
  for (
    let date = startDate;
    SAMPLE_LOCATIONS.includes(location.id) && date <= endDate && date <= today;
    date = addDays(date, 1)
  ) {
    const count = 4 + (hash(`counter ${location.id} ${date}`) % 5);
    for (let index = 0; index < count; index += 1) {
      const saleId = `counter-${mode}-${location.id}-${date}-${index}`;
      const pick = hash(saleId);
      // Between 11 in the morning and 9 at night.
      const at = new Date(
        zonedTime(location.timezone, date, '11:00').getTime() +
          (pick % 600) * MINUTE_MS,
      ).toISOString();
      const items = pickSnacks(saleId, mode, location.id, 2);
      samples.push({
        id: saleId,
        livemode: mode === 'live',
        locationId: location.id,
        code: codeFor(saleId, 8),
        items,
        total: totalOf(items),
        currency,
        method: pick % 5 < 2 ? 'cash' : 'pos',
        createdAt: at,
        collectedAt: at,
        refundedAt: null,
        refund: null,
      });
    }
  }

  const dateOf = ({ createdAt }: CounterSale) =>
    localDate(location.timezone, new Date(createdAt));
  return [
    ...samples,
    ...data.counterSales.filter(
      (sale) =>
        sale.locationId === location.id &&
        sale.livemode === (mode === 'live') &&
        dateOf(sale) >= startDate &&
        dateOf(sale) <= endDate,
    ),
  ]
    .filter(({ createdAt }) => createdAt <= now())
    .map((sale) => {
      const refundedAt = data.counterRefunds[sale.id];
      return refundedAt
        ? {
            ...sale,
            refundedAt,
            refund: refundOf(sale, 'processed', 'requested', refundedAt),
          }
        : sale;
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
};

const recentSales = ({ data, mode }: SignedInContext, location: Location) => {
  const today = localDate(location.timezone, new Date());
  return counterSalesFor(data, location, mode, {
    startDate: addDays(today, -DAYS_LISTED),
    endDate: today,
  }).reverse();
};

const findSale = (context: SignedInContext, saleId: string) => {
  const sale = context.data.locations
    .filter(
      ({ organizationId }) => organizationId === context.user.organizationId,
    )
    .flatMap((location) => recentSales(context, location))
    .find((item) => item.id === saleId);
  if (!sale) throw notFound('Order');
  findLocation(context, sale.locationId);
  return sale;
};

const isAvailable = ({ isSoldOut, stockCount }: MockConcession) =>
  !isSoldOut && stockCount !== 0;

const view = (context: SignedInContext, item: MockConcession) => ({
  ...item,
  currency: organizationOf(context).currency,
  available: isAvailable(item),
});

const findItem = (context: SignedInContext, wanted: string) => {
  const item = context.data.menu.find(
    ({ id, organizationId, mode }) =>
      id === wanted &&
      organizationId === context.user.organizationId &&
      mode === context.mode,
  );
  if (!item) throw notFound('Menu item');
  findLocation(context, item.locationId);
  return item;
};

/** Takes everything or nothing, as the API does. */
export const takeStock = (
  { data, mode }: SignedInContext,
  locationId: string,
  lines: ConcessionLine[],
): SoldConcession[] => {
  const wanted = lines.map(({ itemId, quantity }) => ({
    itemId,
    quantity,
    item: data.menu.find(
      (item) =>
        item.id === itemId &&
        item.mode === mode &&
        item.locationId === locationId,
    ),
  }));
  const gone = wanted.filter(
    ({ item, quantity }) =>
      !item ||
      !isAvailable(item) ||
      (item.stockCount !== null && item.stockCount < quantity),
  );
  if (gone.length) {
    throw new MockError(
      409,
      'concessions_unavailable',
      'One or more snacks are no longer available',
      { itemIds: gone.map(({ itemId }) => itemId) },
    );
  }
  return wanted.map(({ itemId, quantity, item }) => {
    if (item!.stockCount !== null) item!.stockCount -= quantity;
    return { itemId, name: item!.name, price: item!.price, quantity };
  });
};

export const releaseStock = ({ menu }: MockData, items: SoldConcession[]) => {
  for (const { itemId, quantity } of items) {
    const item = menu.find(({ id }) => id === itemId);
    if (item && item.stockCount !== null) item.stockCount += quantity;
  }
};

const ITEM = /^\/dashboard\/concessions\/items\/([^/]+)$/;
const IMAGE = /^\/dashboard\/concessions\/items\/([^/]+)\/image$/;

export const concessionRoutes: Route<SignedInContext>[] = [
  [
    'GET',
    /^\/dashboard\/concessions\/items$/,
    (context) => {
      const location = findLocation(context, context.query.get('locationId')!);
      return {
        data: context.data.menu
          .filter(
            ({ locationId, mode }) =>
              locationId === location.id && mode === context.mode,
          )
          .sort(
            (a, b) =>
              CONCESSION_CATEGORIES.indexOf(a.category) -
                CONCESSION_CATEGORIES.indexOf(b.category) ||
              a.name.localeCompare(b.name),
          )
          .map((item) => view(context, item)),
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/concessions\/items$/,
    (context) => {
      requireManager(context);
      const { data, user, mode, body } = context;
      const input = body as ConcessionInput & {
        locationId: string;
        stockCount: number | null;
      };
      findLocation(context, input.locationId);
      const item: MockConcession = {
        ...input,
        id: id(),
        organizationId: user.organizationId,
        mode,
        imageUrl: null,
        isSoldOut: false,
      };
      data.menu.push(item);
      return { status: 201, data: view(context, item) };
    },
  ],
  [
    'PATCH',
    ITEM,
    (context) => {
      requireManager(context);
      const item = findItem(context, context.params[0]);
      return { data: view(context, Object.assign(item, context.body)) };
    },
  ],
  [
    'DELETE',
    ITEM,
    (context) => {
      requireManager(context);
      const item = findItem(context, context.params[0]);
      context.data.menu = context.data.menu.filter((other) => other !== item);
      return { status: 204 };
    },
  ],
  ...(['POST', 'DELETE'] as const).map((method): Route<SignedInContext> => [
    method,
    IMAGE,
    (context) => {
      requireManager(context);
      const item = findItem(context, context.params[0]);
      item.imageUrl = method === 'POST' ? (context.body as string) : null;
      return { data: view(context, item) };
    },
  ]),
  [
    'PATCH',
    /^\/dashboard\/concessions\/items\/([^/]+)\/stock$/,
    (context) => {
      const item = findItem(context, context.params[0]);
      const { stockCount, previousStockCount, isSoldOut } =
        context.body as StockInput;
      if (
        stockCount !== undefined &&
        item.stockCount !== (previousStockCount ?? null)
      ) {
        throw new MockError(
          409,
          'stock_changed',
          'The stock count changed while you were editing it',
          { stockCount: item.stockCount },
        );
      }
      if (stockCount !== undefined) item.stockCount = stockCount;
      if (isSoldOut !== undefined) item.isSoldOut = isSoldOut;
      return { data: view(context, item) };
    },
  ],

  [
    'GET',
    /^\/dashboard\/concessions\/orders$/,
    (context) => {
      const { query } = context;
      const location = findLocation(context, query.get('locationId')!);
      const code = query.get('code');
      return pageOf(
        recentSales(context, location).filter(
          (sale) => !code || sale.code === code.toUpperCase(),
        ),
        query,
      );
    },
  ],
  [
    'POST',
    /^\/dashboard\/concessions\/orders$/,
    (context) => {
      requireSales(context);
      const { data, mode, body } = context;
      const { locationId, items, method } = body as CounterSaleInput;
      findLocation(context, locationId);
      const sold = takeStock(context, locationId, items);
      const at = now();
      const saleId = id();
      const sale: CounterSale = {
        id: saleId,
        livemode: mode === 'live',
        locationId,
        code: codeFor(saleId, 8),
        items: sold,
        total: totalOf(sold),
        currency: organizationOf(context).currency,
        method,
        createdAt: at,
        collectedAt: at,
        refundedAt: null,
        refund: null,
      };
      data.counterSales.push(sale);
      return { status: 201, data: sale };
    },
  ],
  [
    'POST',
    /^\/dashboard\/concessions\/orders\/([^/]+)\/refund$/,
    (context) => {
      requireManager(context);
      const sale = findSale(context, context.params[0]);
      if (sale.refundedAt) {
        throw new MockError(
          409,
          'order_not_refundable',
          'This order is already refunded',
        );
      }
      context.data.counterRefunds[sale.id] = now();
      return { data: findSale(context, sale.id) };
    },
  ],
];
