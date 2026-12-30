import type { PlatformPayment } from '@/lib/types';
import { startOf } from './billing';
import {
  type Context,
  MockError,
  notFound,
  pageOf,
  type Route,
} from './context';
import { reasonFor } from './payments-waiting';
import { record, signedIn, superAdminOnly } from './platform';
import { findCinema } from './platform-cinemas';

const findPayment = ({ data, params }: Context): PlatformPayment => {
  const payment = data.platform.payments.find(({ id }) => id === params[0]);
  if (!payment) throw notFound('Payment');
  return payment;
};

const drop = ({ data }: Context, payment: PlatformPayment) => {
  data.platform.payments = data.platform.payments.filter(
    (item) => item !== payment,
  );
};

/** Starts the plan that was paid for, or says why not. */
const use = (context: Context, payment: PlatformPayment): boolean => {
  const plan = context.data.plans.find(
    ({ planCode }) => planCode === payment.planCode,
  );
  if (!plan) {
    payment.error = reasonFor(payment.planCode);
    return false;
  }
  if (payment.eventType === 'charge.success') {
    const { billing } = findCinema(context, payment.cinema!.id);
    Object.assign(billing, {
      subscription: startOf(plan.id, payment.createdAt),
      email: billing.email ?? payment.customerEmail,
    });
  }
  drop(context, payment);
  return true;
};

export const platformPaymentRoutes: Route<Context>[] = [
  [
    'GET',
    /^\/platform\/payments$/,
    signedIn(({ data, query }) => pageOf(data.platform.payments, query)),
  ],
  [
    'POST',
    /^\/platform\/payments\/([^/]+)\/match$/,
    superAdminOnly((context, me) => {
      const payment = findPayment(context);
      if (payment.cinema) {
        throw new MockError(409, 'payment_already_matched', 'Already matched');
      }
      const { organizationId } = context.body as { organizationId: string };
      const { id, name, slug } = findCinema(context, organizationId);
      const theirs = context.data.platform.payments.filter(
        (item) => !item.cinema && item.customerEmail === payment.customerEmail,
      );
      for (const item of theirs) item.cinema = { id, name, slug };
      const failed = theirs.filter((item) => !use(context, item)).length;
      record(context, 'payment.matched', name, me.email, {
        from: payment.customerEmail,
      });
      return { data: { matched: theirs.length, failed } };
    }),
  ],
  [
    'POST',
    /^\/platform\/payments\/([^/]+)\/retry$/,
    superAdminOnly((context, me) => {
      const payment = findPayment(context);
      if (!payment.cinema) {
        throw new MockError(409, 'payment_not_matched', 'Match it first');
      }
      if (!use(context, payment)) {
        throw new MockError(
          409,
          'payment_failed_again',
          'Still can’t be used',
          {
            reason: payment.error,
          },
        );
      }
      record(context, 'payment.retried', payment.cinema.name, me.email);
      return { status: 204 };
    }),
  ],
  [
    'POST',
    /^\/platform\/payments\/([^/]+)\/ignore$/,
    superAdminOnly((context, me) => {
      const payment = findPayment(context);
      drop(context, payment);
      const target =
        payment.cinema?.name ?? payment.customerEmail ?? payment.id;
      record(context, 'payment.ignored', target, me.email);
      return { status: 204 };
    }),
  ],
];
