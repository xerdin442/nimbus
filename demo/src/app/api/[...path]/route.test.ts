import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const ID = '3f2b8c1e-5a4d-4e6f-8a9b-0c1d2e3f4a5b';
const SITE = 'https://lagoon.example';
const upstream = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv('NIMBUS_API_URL', 'https://nimbus.example/api');
  vi.stubEnv('NIMBUS_PUBLISHABLE_KEY', 'pk_test_1');
  vi.stubEnv('NIMBUS_SECRET_KEY', 'sk_test_1');
  vi.stubGlobal('fetch', upstream);
  upstream.mockImplementation(async () => Response.json({ data: {} }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  upstream.mockReset();
});

const call = async (path: string, body?: unknown) => {
  const route = await import('./route');
  const request = new NextRequest(`${SITE}/api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Idempotency-Key': 'key-1' },
  });
  const params = Promise.resolve({
    path: path.split('?')[0].slice(1).split('/').map(decodeURIComponent),
  });
  return (body === undefined ? route.GET : route.POST)(request, { params });
};
const sent = () => {
  const [url, init] = upstream.mock.calls[0];
  return {
    url,
    body: init?.body && JSON.parse(String(init.body)),
    headers: init?.headers as Record<string, string>,
  };
};

it('reads the programme with the publishable key', async () => {
  await call(`/locations/${ID}/showtimes?date=2026-12-27`);
  expect(sent().url).toBe(
    `https://nimbus.example/api/v1/locations/${ID}/showtimes?date=2026-12-27`,
  );
  expect(sent().headers.Authorization).toBe('Bearer pk_test_1');
});

it('passes nothing else on to Nimbus', async () => {
  for (const path of [
    '/reservations',
    `/tickets/${ID}/qr`,
    `/reservations/${ID}/refund`,
    '/showtimes/..%2F..%2Fdashboard',
  ]) {
    expect((await call(path)).status).toBe(404);
  }
  expect((await call(`/reservations/${ID}/refund`, {})).status).toBe(404);
  expect(upstream).not.toHaveBeenCalled();
});

it('books with the secret key, after checking the details', async () => {
  const booking = {
    showtimeId: ID,
    seatIds: [ID],
    customer: { name: ' Tomi ', email: 'tomi@example.com', phone: '1' },
    externalCustomerId: 'x',
  };
  expect(
    (await call('/reservations', { ...booking, seatIds: [] })).status,
  ).toBe(400);
  expect(upstream).not.toHaveBeenCalled();

  await call('/reservations', booking);
  expect(sent().headers).toMatchObject({
    Authorization: 'Bearer sk_test_1',
    'Idempotency-Key': 'key-1',
  });
  expect(sent().body).toEqual({
    showtimeId: ID,
    seatIds: [ID],
    customer: { name: 'Tomi', email: 'tomi@example.com' },
  });
});

it('keeps what a customer has no use for off a booking', async () => {
  upstream.mockResolvedValue(
    Response.json({ data: { id: ID, customerPhone: '1', livemode: false } }),
  );
  const { data } = await (await call(`/reservations/${ID}`)).json();
  expect(data).toEqual({ id: ID });
});

it('brings people back to their booking after they pay', async () => {
  await call(`/reservations/${ID}/checkout`, { callbackUrl: 'https://evil' });
  expect(sent().body).toEqual({
    callbackUrl: `${SITE}/bookings/${ID}?paid=1`,
  });
});

it('says so when Nimbus is down', async () => {
  upstream.mockRejectedValue(new Error('refused'));
  const res = await call('/locations');
  expect(res.status).toBe(502);
});
