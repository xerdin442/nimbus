import { rowLabels, seatNumber } from '@/lib/seat-grid';
import { type MockPlatform, seedPlatform } from './platform';
import type {
  ApiKey,
  CinemaScreen,
  CounterSale,
  CustomLimit,
  Invitation,
  Location,
  MailConfig,
  Membership,
  Mode,
  Movie,
  Organization,
  OrganizationSettings,
  PaymentConfig,
  SeatLayout,
  SeatType,
  PlatformPlan,
  Reservation,
  User,
  WebhookEndpoint,
} from '@/lib/types';
import {
  loadPlans,
  type MockBilling,
  sampleBilling,
  seedPlans,
  LAGOON,
} from './billing';
import { type MockConcession, seedMenu } from './concessions';
import { seedMovies } from './movies';
import type { ReservationChange } from './reservations';
import type { MockShowtime } from './showtimes';

export interface MockOrganization extends Organization {
  slug: string;
  billing: MockBilling;
  customLimits: CustomLimit[];
  settings: OrganizationSettings;
  /** Test-mode emails from here on go to the notification email. */
  testEmailsSince: string | null;
  payments: Partial<Record<Mode, PaymentConfig>>;
  mail: MailConfig | null;
}

export type MockEndpoint = Owned<WebhookEndpoint> & {
  mode: Mode;
  stoppedAt: string | null;
};

export interface MockUser extends User {
  organizationId: string;
  role: Membership['role'];
  locationIds: string[];
  joinedAt: string;
}

type Owned<T> = T & { organizationId: string };
export type MockMovie = Owned<Movie> & { mode: Mode };

/** Everything the mock API knows. Kept in the browser's storage. */
export interface MockData {
  signedInAs: string | null;
  users: MockUser[];
  organizations: MockOrganization[];
  locations: Owned<Location>[];
  screens: Owned<CinemaScreen>[];
  /** Current layout by screen id. */
  layouts: Record<string, SeatLayout>;
  apiKeys: Owned<ApiKey>[];
  invitations: Owned<Invitation>[];
  webhookEndpoints: MockEndpoint[];
  /** When an email that failed was sent again, by its id. */
  emailRetries: Record<string, string>;
  /** Layouts replaced by a newer version, which showtimes can still use. */
  oldLayouts: SeatLayout[];
  /** Oldest first. */
  movies: MockMovie[];
  showtimes: MockShowtime[];
  /** By reservation id. */
  reservationChanges: Record<string, ReservationChange>;
  /** Sold at the counter by whoever is trying the demo. */
  sales: Reservation[];
  menu: MockConcession[];
  /** Snacks sold on their own by whoever is trying the demo. */
  counterSales: CounterSale[];
  /** When a counter sale was refunded, by its id. */
  counterRefunds: Record<string, string>;
  /** When snacks were handed over, by reservation id. */
  collections: Record<string, string>;
  /** When tickets were scanned in the demo, by ticket id. */
  checkIns: Record<string, string>;
  /** The last day the sample programme covers in each mode. */
  programmedUntil: Partial<Record<Mode, string>>;
  platform: MockPlatform;
  plans: PlatformPlan[];
}

export const DEMO_USERS = {
  owner: 'ada@lagoon.example',
  manager: 'tunde@lagoon.example',
  staff: 'efua@lagoon.example',
} as const;

/** What a cinema starts with. */
export const DEFAULT_SETTINGS: OrganizationSettings = {
  adsMinutes: 15,
  cleanupMinutes: 15,
  holdMinutes: 10,
  sendTestEmailsToMe: false,
  companyLogo: null,
  emailHeaderImage: null,
  instagram: null,
  facebook: null,
  tiktok: null,
  twitter: null,
};

const ORG = LAGOON.id;
const LEKKI = 'loc-lekki';
const SURULERE = 'loc-surulere';
const ABUJA = 'loc-abuja';
const JOINED = '2026-10-05T09:00:00.000Z';

/** Labels a grid the way the API does when a layout is saved. */
export const buildLayout = (
  id: string,
  version: number,
  grid: (SeatType | null)[][],
  skipped?: string[],
): SeatLayout => {
  const labels = rowLabels(grid, skipped);
  const seats = grid.flatMap((cells, gridRow) =>
    cells.flatMap((type, gridColumn) =>
      type
        ? [
            {
              gridRow,
              gridColumn,
              rowLabel: labels[gridRow]!,
              number: seatNumber(cells, gridColumn),
              type,
            },
          ]
        : [],
    ),
  );
  return {
    id,
    version,
    rows: grid.length,
    columns: grid[0].length,
    capacity: seats.length,
    seats,
  };
};

const SEATS: Record<string, SeatType | null> = {
  s: 'standard',
  v: 'vip',
  c: 'couple',
  w: 'wheelchair',
  '.': null,
};

/** Rows drawn as text, screen side first. */
const draw = (id: string, rows: string[]): SeatLayout =>
  buildLayout(
    id,
    1,
    rows.map((row) => [...row].map((seat) => SEATS[seat])),
  );

const PREMIERE = [
  '....ssssssssss....',
  '..ssssssssssssss..',
  'ww.ssssssssssss.ww',
  'sss.ssssssssss.sss',
  'sss.ssssssssss.sss',
  'sss.ssssssssss.sss',
  'sss.ssssssssss.sss',
  '..................',
  'vvv.vvvvvvvvvv.vvv',
  'vvv.vvvvvvvvvv.vvv',
  'cccc.cccccccc.cccc',
];
const STANDARD = [
  '.ssssss.ssssss.',
  'sssssss.sssssss',
  'sssssss.sssssss',
  'sssssss.sssssss',
  'sssssss.sssssss',
  'sssssss.sssssss',
  'vvvvvvv.vvvvvvv',
  'ww.ssss.ssss.ww',
];
const LOUNGE = [
  '..vv.vv.vv..',
  'vv.vv..vv.vv',
  '............',
  'cc.cc..cc.cc',
  'cc.cc..cc.cc',
  'w..cc..cc..w',
];

const location = (
  id: string,
  name: string,
  address: string,
  city: string,
  phone: string | null,
  archivedAt: string | null = null,
) => ({
  id,
  organizationId: ORG,
  name,
  address,
  city,
  phone,
  archivedAt,
  timezone: 'Africa/Lagos',
});

const screen = (
  id: string,
  locationId: string,
  name: string,
  format: string | null,
  archivedAt: string | null = null,
) => ({ id, organizationId: ORG, locationId, name, format, archivedAt });

const apiKey = (type: ApiKey['type'], last4: string) => ({
  id: `key-${type}`,
  organizationId: ORG,
  type,
  livemode: false,
  prefix: type === 'secret' ? 'sk_test_' : 'pk_test_',
  last4,
  revokedAt: null,
  createdAt: JOINED,
});

const user = (
  role: keyof typeof DEMO_USERS,
  name: string,
  locationIds: string[] = [],
): MockUser => ({
  id: `user-${role}`,
  organizationId: ORG,
  email: DEMO_USERS[role],
  name,
  emailVerifiedAt: JOINED,
  role,
  locationIds,
  joinedAt: JOINED,
});

export const seedData = (): MockData => ({
  // The cinemas' subscriptions look their plans up.
  plans: loadPlans(seedPlans()),
  platform: seedPlatform(),
  signedInAs: null,
  users: [
    user('owner', 'Ada Obi'),
    user('manager', 'Tunde Bello', [LEKKI, SURULERE]),
    user('staff', 'Efua Mensah', [LEKKI]),
  ],
  organizations: [
    {
      ...LAGOON,
      country: 'NG',
      currency: 'NGN',
      billing: sampleBilling('pro', DEMO_USERS.owner),
      customLimits: [],
      notificationEmail: DEMO_USERS.owner,
      settings: {
        ...DEFAULT_SETTINGS,
        instagram: 'https://instagram.com/lagoon.example',
        tiktok: 'https://tiktok.com/@lagoon.example',
      },
      testEmailsSince: null,
      payments: {
        test: {
          status: 'verified',
          lastError: null,
          verifiedAt: JOINED,
          last4: '4f2a',
          isWebhookVerified: true,
          webhookVerifiedAt: JOINED,
        },
      },
      mail: {
        provider: 'resend',
        status: 'verified',
        lastError: null,
        verifiedAt: JOINED,
        fromEmail: 'tickets@lagoon.example',
        fromName: 'Lagoon Pictures',
        replyTo: 'hello@lagoon.example',
      },
      verification: {
        isVerified: false,
        verifiedAt: null,
        paymentConfig: { test: 'verified', live: null },
        mailConfig: 'verified',
      },
    },
  ],
  locations: [
    location(
      LEKKI,
      'Lagoon Lekki',
      '14 Admiralty Way, Lekki Phase 1',
      'Lagos',
      '+234 800 000 0001',
    ),
    location(
      SURULERE,
      'Lagoon Surulere',
      '62 Adeniran Ogunsanya Street',
      'Lagos',
      '+234 800 000 0002',
    ),
    location(
      ABUJA,
      'Lagoon Abuja',
      '9 Aminu Kano Crescent, Wuse 2',
      'Abuja',
      null,
      '2026-11-20T10:00:00.000Z',
    ),
  ],
  screens: [
    screen('scr-lekki-1', LEKKI, 'Screen 1', 'IMAX'),
    screen('scr-lekki-2', LEKKI, 'Screen 2', '3D'),
    screen('scr-lekki-3', LEKKI, 'The Lounge', 'VIP'),
    screen('scr-surulere-1', SURULERE, 'Screen 1', null),
    screen('scr-surulere-2', SURULERE, 'Screen 2', null),
    screen(
      'scr-surulere-3',
      SURULERE,
      'Screen 3',
      null,
      '2026-12-01T10:00:00.000Z',
    ),
  ],
  layouts: {
    'scr-lekki-1': draw('lay-lekki-1', PREMIERE),
    'scr-lekki-2': draw('lay-lekki-2', STANDARD),
    'scr-lekki-3': draw('lay-lekki-3', LOUNGE),
    'scr-surulere-1': draw('lay-surulere-1', STANDARD),
    'scr-surulere-3': draw('lay-surulere-3', LOUNGE),
  },
  oldLayouts: [],
  showtimes: [],
  reservationChanges: {},
  sales: [],
  menu: seedMenu(ORG),
  counterSales: [],
  counterRefunds: {},
  collections: {},
  checkIns: {},
  programmedUntil: {},
  movies: seedMovies(ORG),
  apiKeys: [apiKey('publishable', '7k2m'), apiKey('secret', 'x9qd')],
  invitations: [
    {
      id: 'invite-surulere',
      organizationId: ORG,
      email: 'femi@lagoon.example',
      role: 'manager',
      locationIds: [SURULERE],
      expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60_000).toISOString(),
    },
  ],
  webhookEndpoints: [
    {
      id: 'hook-site',
      organizationId: ORG,
      mode: 'test',
      url: 'https://lagoon.example/api/nimbus',
      events: [
        'reservation.confirmed',
        'reservation.refunded',
        'ticket.checked_in',
      ],
      enabled: true,
      createdAt: JOINED,
      stoppedAt: null,
    },
  ],
  emailRetries: {},
});
