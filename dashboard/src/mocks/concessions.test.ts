import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { setAccessToken } from '@/lib/api-client';
import { localDate } from '@/lib/schedule';
import { DEMO_USERS } from './data';
import { resetMockData } from './server';

const LEKKI = 'loc-lekki';
const signIn = (role: keyof typeof DEMO_USERS) =>
  api.auth.login({ email: DEMO_USERS[role], password: 'anything at all' });
const find = async (name: string) =>
  (await api.concessions.menu('test', LEKKI)).find(
    (item) => item.name === name,
  )!;

beforeEach(async () => {
  vi.stubGlobal('location', { pathname: '/demo' });
  vi.stubGlobal('fetch', () => {
    throw new Error('The mock must never use the network');
  });
  resetMockData();
  setAccessToken(null);
  await signIn('owner');
});

it('lets managers change the menu, and staff only its stock', async () => {
  const input = {
    name: 'Nachos',
    description: null,
    category: 'snacks',
    price: 180_000,
  } as const;
  const { id } = await api.concessions.create('test', {
    ...input,
    locationId: LEKKI,
    stockCount: 2,
  });
  await expect(find('Nachos')).resolves.toMatchObject({
    available: true,
    currency: 'NGN',
  });
  expect(
    (await api.concessions.menu('live', LEKKI)).some((item) => item.id === id),
  ).toBe(false);

  await signIn('staff');
  await expect(api.concessions.update('test', id, input)).rejects.toMatchObject(
    { code: 'insufficient_role' },
  );
  await expect(
    api.concessions.setStock('test', id, {
      stockCount: 0,
      previousStockCount: 2,
    }),
  ).resolves.toMatchObject({ stockCount: 0, available: false });
  await expect(
    api.concessions.setStock('test', id, {
      stockCount: 9,
      previousStockCount: 2,
    }),
  ).rejects.toMatchObject({
    code: 'stock_changed',
    details: { stockCount: 0 },
  });
});

it('sells snacks on their own, and refunds them once', async () => {
  const hotDog = await find('Hot dog');
  const sell = (quantity: number) =>
    api.concessions.sell('test', {
      locationId: LEKKI,
      items: [{ itemId: hotDog.id, quantity }],
      method: 'cash',
    });
  const sale = await sell(2);
  expect(sale).toMatchObject({ total: 2 * hotDog.price, refund: null });
  await expect(find('Hot dog')).resolves.toMatchObject({
    stockCount: hotDog.stockCount! - 2,
  });
  await expect(sell(hotDog.stockCount!)).rejects.toMatchObject({
    code: 'concessions_unavailable',
    details: { itemIds: [hotDog.id] },
  });

  const query = { locationId: LEKKI, code: sale.code };
  const found = await api.concessions.sales('test', query, 1);
  expect(found.data).toEqual([sale]);

  await expect(api.concessions.refund('test', sale.id)).resolves.toMatchObject({
    refund: { amount: sale.total },
  });
  await expect(api.concessions.refund('test', sale.id)).rejects.toMatchObject({
    code: 'order_not_refundable',
  });
  // Handed over, so it doesn't go back on the shelf.
  await expect(find('Hot dog')).resolves.toMatchObject({
    stockCount: hotDog.stockCount! - 2,
  });
});

it('adds snacks to a ticket sale, and hands them over once', async () => {
  const hotDog = await find('Hot dog');
  const today = localDate('Africa/Lagos', new Date());
  const tomorrow = localDate(
    'Africa/Lagos',
    new Date(Date.now() + 24 * 60 * 60_000),
  );
  const showings = [
    ...(await api.showtimes.list('test', LEKKI, today)),
    ...(await api.showtimes.list('test', LEKKI, tomorrow)),
  ];
  const showing = showings.find(
    ({ status, startsAt, seats }) =>
      status === 'published' &&
      Date.parse(startsAt) > Date.now() &&
      seats.available > 1,
  )!;
  const sell = async () => {
    const { seats } = await api.showtimes.seats('test', showing.id);
    const seat = seats.find(({ available }) => available)!;
    const sale = await api.reservations.sell('test', {
      showtimeId: showing.id,
      seatIds: [seat.id],
      method: 'pos',
      concessions: [{ itemId: hotDog.id, quantity: 1 }],
    });
    expect(sale.total).toBe(seat.price + hotDog.price);
    return sale;
  };

  // Not collected yet, so a refund puts it back.
  await api.reservations.refund('test', (await sell()).id);
  await expect(find('Hot dog')).resolves.toMatchObject({
    stockCount: hotDog.stockCount,
  });

  const { id, concessions } = await sell();
  const collected = await api.concessions.collect('test', concessions!.id);
  expect(collected.collectedAt).not.toBeNull();
  await expect(
    api.concessions.collect('test', concessions!.id),
  ).rejects.toMatchObject({ code: 'order_already_collected' });
  await api.reservations.refund('test', id);
  await expect(find('Hot dog')).resolves.toMatchObject({
    stockCount: hotDog.stockCount! - 1,
  });
});

it('keeps snack money apart from ticket money in reports', async () => {
  const { data: sales } = await api.concessions.sales(
    'live',
    { locationId: LEKKI },
    1,
  );
  const sale = sales.at(-1)!;
  const date = localDate('Africa/Lagos', new Date(sale.createdAt));
  const query = { locationId: LEKKI, startDate: date, endDate: date };
  const before = (await api.reports.summary(query)).totals;
  await api.concessions.refund('live', sale.id);

  const { totals, byDay } = await api.reports.summary(query);
  expect(totals.netRevenue).toBe(before.netRevenue);
  expect(totals.concessions).toEqual({
    orders: before.concessions.orders - 1,
    revenue: before.concessions.revenue,
    refunds: before.concessions.refunds + sale.total,
    netRevenue: before.concessions.netRevenue - sale.total,
  });
  expect(byDay[0].concessions).toEqual(totals.concessions);
});
