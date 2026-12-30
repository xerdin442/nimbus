import type { CustomLimit, PlanUsage, PlatformCinema } from '@/lib/types';
import {
  HARBOUR,
  type MockBilling,
  type MockSubscription,
  NO_BILLING,
  startOf,
} from './billing';

const DAY_MS = 24 * 60 * 60_000;
const daysFrom = (days: number) =>
  new Date(Date.now() + days * DAY_MS).toISOString();

export const FESTIVAL = 'Hosting the winter film festival';

/** A made-up cinema, known only to the platform. */
export interface MockCinema extends PlatformCinema {
  billing: MockBilling;
  customLimits: CustomLimit[];
  counts: Omit<PlanUsage, 'tickets'>;
}

const cinema = (
  name: string,
  {
    planId,
    started = 9,
    sold = 0,
    size = 1,
    subscription,
    customLimits = [],
  }: {
    planId?: string;
    /** Days ago. */
    started?: number;
    sold?: number;
    /** Locations. The other counts follow from it. */
    size?: number;
    subscription?: Partial<MockSubscription>;
    customLimits?: CustomLimit[];
  } = {},
): MockCinema => {
  const slug = name.toLowerCase().replaceAll(' ', '-');
  return {
    id: `org-${slug}`,
    name,
    slug,
    billing: planId
      ? {
          subscription: {
            ...startOf(planId, daysFrom(-started)),
            ...subscription,
          },
          email: `accounts@${slug}.example`,
          ticketsSold: sold,
          checkout: null,
        }
      : NO_BILLING,
    customLimits,
    counts: {
      locations: size,
      screens: size * 4,
      staff: { members: size + 2, pendingInvites: 0 },
      liveApiKeys: planId ? 1 : 0,
      liveWebhookEndpoints: planId ? 1 : 0,
    },
  };
};

export const seedCinemas = (setBy: string): MockCinema[] => [
  cinema(HARBOUR.name, {
    planId: 'plan-enterprise-harbour',
    started: 100,
    sold: 188_240,
    size: 14,
  }),
  cinema('Palm Grove Cinema', {
    planId: 'plan-pro-monthly',
    started: 33,
    sold: 21_730,
    size: 4,
    subscription: {
      status: 'past_due',
      currentPeriodEnd: daysFrom(-5),
      nextPaymentDate: daysFrom(-5),
      graceEndsAt: daysFrom(2),
    },
  }),
  cinema('Sunbird Screens', {
    planId: 'plan-basic-monthly',
    started: 41,
    sold: 1_905,
    size: 2,
    subscription: {
      status: 'suspended',
      currentPeriodEnd: daysFrom(-10),
      nextPaymentDate: daysFrom(-10),
      graceEndsAt: daysFrom(-3),
    },
  }),
  cinema('Northlight Cinemas', {
    planId: 'plan-pro-monthly',
    started: 16,
    sold: 52_310,
    size: 9,
    customLimits: [
      { key: 'tickets.monthly', value: 80_000 },
      { key: 'members.max', value: 40 },
    ].map(
      (limit) =>
        ({
          ...limit,
          reason: FESTIVAL,
          setBy,
          updatedAt: daysFrom(-2.5),
        }) as CustomLimit,
    ),
  }),
  cinema('The Old Mill Picturehouse', {
    planId: 'plan-basic-first',
    sold: 860,
  }),
  cinema('Bluebird Cinema', {
    planId: 'plan-basic-monthly',
    started: 21,
    sold: 4_620,
    size: 3,
  }),
  cinema('Cedar House Pictures', { planId: 'plan-basic-monthly', sold: 1_290 }),
  cinema('Corner Reel', {
    planId: 'plan-basic-monthly',
    started: 27,
    sold: 3_310,
    size: 2,
  }),
  cinema('Kite Cinema', {
    planId: 'plan-basic-monthly',
    started: 4,
    sold: 214,
  }),
  cinema('Weaverbird Cinema', {
    planId: 'plan-basic-monthly',
    started: 18,
    sold: 2_045,
  }),
  cinema('Coral Bay Cinemas', {
    planId: 'plan-basic-annually',
    started: 140,
    sold: 2_780,
    size: 2,
  }),
  cinema('Lantern Picturehouse', {
    planId: 'plan-basic-annually',
    started: 75,
    sold: 1_160,
  }),
  cinema('Riverside Reels', {
    planId: 'plan-pro-monthly',
    started: 11,
    sold: 17_905,
    size: 6,
  }),
  cinema('Marigold Cinema', {
    planId: 'plan-basic-monthly',
    started: 64,
    subscription: { status: 'cancelled', currentPeriodEnd: daysFrom(-3) },
  }),
  cinema('Starboard Screens', {
    planId: 'plan-pro-monthly',
    started: 52,
    size: 2,
    subscription: { status: 'cancelled', currentPeriodEnd: daysFrom(-22) },
  }),
  ...[
    'Dune Street Cinema',
    'Eastgate Screens',
    'Garden City Pictures',
    'Silver Acacia Cinema',
    'Tamarind Pictures',
    'Velvet Row Cinema',
  ].map((name) => cinema(name)),
];
