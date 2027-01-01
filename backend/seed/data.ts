import type { SeatPrices, SeatType } from '@src/db/schema/types';

/** The sample cinema, the same one as in the dashboard's demo. Everyone and every film is invented. */
export const CINEMA = {
  name: 'Lagoon Pictures',
  country: 'NG',
  currency: 'NGN',
} as const;

export const PASSWORD = 'lagoon-pictures';
export const TIMEZONE = 'Africa/Lagos';
/** Lagos has no daylight saving time. */
export const UTC_OFFSET = '+01:00';

export const PEOPLE = {
  owner: { name: 'Ada Obi', email: 'ada@lagoon.example' },
  manager: { name: 'Tunde Bello', email: 'tunde@lagoon.example' },
  staff: { name: 'Efua Mensah', email: 'efua@lagoon.example' },
} as const;

/** In kobo. */
export const PRICES: Required<SeatPrices> = {
  standard: 450_000,
  vip: 800_000,
  couple: 1_200_000,
  wheelchair: 450_000,
};

export const SEATS: Record<string, SeatType> = {
  s: 'standard',
  v: 'vip',
  c: 'couple',
  w: 'wheelchair',
};

/** Screen side first. A dot is an aisle. */
const HALL = [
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

/** Start times are at least three hours apart, longer than any film with its ads and cleanup. */
export const LOCATIONS = [
  {
    name: 'Lagoon Lekki',
    address: '14 Admiralty Way, Lekki Phase 1',
    city: 'Lagos',
    phone: '+234 800 000 0001',
    screens: [
      {
        name: 'Screen 1',
        format: 'IMAX',
        layout: HALL,
        times: ['11:00', '14:00', '17:00', '20:00'],
      },
      {
        name: 'The Lounge',
        format: 'VIP',
        layout: LOUNGE,
        times: ['16:00', '19:30'],
      },
    ],
  },
  {
    name: 'Lagoon Surulere',
    address: '62 Adeniran Ogunsanya Street',
    city: 'Lagos',
    phone: '+234 800 000 0002',
    screens: [
      {
        name: 'Screen 1',
        layout: HALL,
        times: ['12:00', '15:00', '18:00'],
      },
      { name: 'Screen 2', layout: HALL, times: ['16:30', '19:30'] },
    ],
  },
];

export const FILMS = [
  {
    title: 'The Kite Thief of Badagry',
    runtimeMinutes: 101,
    rating: 'U',
    language: 'English',
    genres: ['Adventure', 'Family'],
    synopsis:
      'Someone is stealing the kites from the festival, and Bisi’s little brother is the only suspect.',
  },
  {
    title: 'Harmattan Letters',
    runtimeMinutes: 118,
    rating: '12A',
    language: 'English',
    genres: ['Romance', 'Drama'],
    synopsis:
      'Every dusty season a letter arrives from someone who hasn’t been born yet.',
  },
  {
    title: 'Low Tide, High Noise',
    runtimeMinutes: 107,
    rating: '15',
    language: 'English',
    genres: ['Music', 'Romance'],
    synopsis:
      'A highlife band gets one summer on a sinking houseboat to finish the record that broke them up.',
  },
  {
    title: 'Auntie Versus the Robots',
    runtimeMinutes: 95,
    rating: 'PG',
    language: 'English',
    genres: ['Comedy', 'Science fiction'],
    synopsis:
      'The delivery robots have taken over the market. Nobody told Auntie she was meant to surrender.',
  },
  {
    title: 'Second Moon Over Jos',
    runtimeMinutes: 124,
    rating: 'PG',
    language: 'English',
    genres: ['Science fiction', 'Mystery'],
    synopsis:
      'When a second moon rises over the plateau, a radio presenter is the only one who can hear it.',
  },
  {
    title: 'Satellite Town',
    runtimeMinutes: 112,
    rating: '12A',
    language: 'Yoruba',
    genres: ['Drama'],
    synopsis:
      'One rooftop, one dish, and a whole street that wants to watch the final.',
  },
];

/** `stock` is left out of what nobody counts. */
export const MENU = [
  { name: 'Regular popcorn', category: 'popcorn', price: 200_000 },
  {
    name: 'Large popcorn',
    category: 'popcorn',
    price: 300_000,
    description: 'Salted, sweet or half and half',
  },
  { name: 'Bottled water', category: 'drinks', price: 50_000 },
  { name: 'Fountain drink', category: 'drinks', price: 150_000 },
  { name: 'Zobo', category: 'drinks', price: 120_000, stock: 34 },
  { name: 'Hot dog', category: 'snacks', price: 250_000, stock: 18 },
  { name: 'Chin chin', category: 'snacks', price: 100_000, stock: 42 },
  { name: 'Ice cream tub', category: 'snacks', price: 220_000, stock: 3 },
  {
    name: 'Date night',
    category: 'combos',
    price: 650_000,
    description: 'Large popcorn and two fountain drinks',
  },
] as const;

export const CUSTOMERS = [
  'Bola Adeyemi',
  'Chidi Nwosu',
  'Ngozi Eze',
  'Yusuf Danladi',
  'Amara Okafor',
  'Kemi Balogun',
  'Ifeanyi Uche',
  'Zainab Sule',
];
