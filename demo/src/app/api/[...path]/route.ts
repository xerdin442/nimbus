import type { NextRequest } from 'next/server';
import { callNimbus } from '@/lib/nimbus';
import { reservationSchema } from '@/lib/reservation-input';
import { publicReservation } from '@/lib/public-reservation';
import type { Reservation } from '@/lib/types';

const ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
/** The only things a visitor can read, with the key that needs no secret. */
const CATALOG = new RegExp(
  `^/(locations|locations/${ID}/(movies|showtimes)|showtimes/${ID}(/seats)?)$`,
);
const RESERVATION = new RegExp(`^/reservations/${ID}$`);
const ACTION = new RegExp(`^/reservations/${ID}/(checkout|cancel)$`);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Context = { params: Promise<{ path: string[] }> };

const pathOf = async ({ params }: Context) =>
  `/${(await params).path.join('/')}`;

const fail = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status });

const notFound = () => fail(404, 'not_found', 'Not found');

/** Passes on what Nimbus says, less anything about a reservation that its customer doesn't need. */
const relay = async (call: Promise<Response>, isReservation = false) => {
  try {
    const res = await call;
    const body = await res.json();
    return Response.json(
      res.ok && isReservation
        ? { data: publicReservation(body.data as Reservation) }
        : body,
      { status: res.status },
    );
  } catch {
    return fail(502, 'nimbus_unreachable', 'Could not reach Nimbus');
  }
};

export async function GET(request: NextRequest, context: Context) {
  const path = await pathOf(context);
  if (RESERVATION.test(path)) return relay(callNimbus(path, 'secret'), true);
  if (!CATALOG.test(path)) return notFound();

  const date = request.nextUrl.searchParams.get('date');
  return relay(
    callNimbus(
      date && DATE.test(date) ? `${path}?date=${date}` : path,
      'publishable',
    ),
  );
}

export async function POST(request: NextRequest, context: Context) {
  const path = await pathOf(context);
  if (path === '/reservations') {
    const input = reservationSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) {
      return fail(400, 'invalid_reservation', 'Check the seats and details');
    }
    return relay(
      callNimbus(path, 'secret', {
        method: 'POST',
        body: JSON.stringify(input.data),
        idempotencyKey: request.headers.get('Idempotency-Key') ?? undefined,
      }),
      true,
    );
  }

  const action = ACTION.exec(path)?.[1];
  if (action === 'cancel') {
    return relay(callNimbus(path, 'secret', { method: 'POST' }), true);
  }
  if (action === 'checkout') {
    const id = path.split('/')[2];
    const callbackUrl = `${request.nextUrl.origin}/bookings/${id}?paid=1`;
    return relay(
      callNimbus(path, 'secret', {
        method: 'POST',
        body: JSON.stringify({ callbackUrl }),
      }),
    );
  }
  return notFound();
}
