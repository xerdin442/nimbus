import type { PlatformPayment } from '@/lib/types';

const HOUR_MS = 60 * 60_000;
const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * HOUR_MS).toISOString();

export const reasonFor = (planCode: string | null) =>
  `No plan in Nimbus has the code ${planCode}. Add it, then try again.`;

const payment = (
  id: string,
  hours: number,
  overrides: Partial<PlatformPayment>,
): PlatformPayment => ({
  id: `payment-${id}`,
  eventType: 'charge.success',
  planCode: null,
  subscriptionCode: null,
  error: null,
  createdAt: hoursAgo(hours),
  cinema: null,
  planName: null,
  customerEmail: null,
  amount: null,
  currency: null,
  reference: null,
  ...overrides,
});

const DUNE = {
  customerEmail: 'halima@dunestreet.example',
  planCode: 'PLN_demo_basic_monthly',
  planName: 'Basic monthly',
};

/** One for each thing that can be done: match it, add its plan and try again, or ignore it. */
export const seedPayments = (): PlatformPayment[] => [
  payment('dune-start', 3, {
    ...DUNE,
    eventType: 'subscription.create',
    subscriptionCode: 'SUB_demo_dune',
  }),
  payment('dune-charge', 3.01, {
    ...DUNE,
    amount: 7_500_000,
    currency: 'NGN',
    reference: 'nmb-demo-7c1f20',
  }),
  payment('eastgate', 26, {
    planCode: 'PLN_demo_monthly_2027',
    error: reasonFor('PLN_demo_monthly_2027'),
    cinema: {
      id: 'org-eastgate-screens',
      name: 'Eastgate Screens',
      slug: 'eastgate-screens',
    },
    customerEmail: 'accounts@eastgate-screens.example',
    amount: 26_000_000,
    currency: 'NGN',
    reference: 'nmb-demo-40be93',
  }),
  payment('popcorn', 71, {
    planCode: 'PLN_popcorn_club',
    customerEmail: 'orders@popcornclub.example',
    amount: 1_200_000,
    currency: 'NGN',
    reference: 'pop-88213',
  }),
];
