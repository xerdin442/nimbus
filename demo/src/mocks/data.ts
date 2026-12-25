import type { Location, Movie, SeatType } from '@/lib/types';

export const LOCATIONS: Location[] = [
  {
    id: 'lekki',
    name: 'Lagoon Lekki',
    address: '14 Admiralty Way, Lekki Phase 1',
    city: 'Lagos',
    timezone: 'Africa/Lagos',
  },
  {
    id: 'surulere',
    name: 'Lagoon Surulere',
    address: '62 Adeniran Ogunsanya Street',
    city: 'Lagos',
    timezone: 'Africa/Lagos',
  },
];

export const MOVIES: Movie[] = [
  {
    id: 'doomsday',
    title: 'Avengers: Doomsday',
    synopsis:
      'Heroes from three different universes are set on a collision course, and meet a threat bigger than any of them.',
    runtimeMinutes: 152,
    rating: 'PG-13',
    genres: ['Action', 'Science fiction'],
    posterUrl: '/posters/avengers-doomsday.webp',
    posterFocus: 0.13,
  },
  {
    id: 'dune',
    title: 'Dune: Part Three',
    synopsis:
      'Paul Atreides has ruled as Emperor for almost two decades. Old allies, new enemies and a conspiracy are closing in.',
    runtimeMinutes: 151,
    rating: 'PG-13',
    genres: ['Science fiction', 'Adventure'],
    posterUrl: '/posters/dune-part-three.webp',
    posterFocus: 0.72,
  },
  {
    id: 'four',
    title: 'The Four: No One Fights Alone',
    synopsis:
      'Esosa and three fiercely loyal women leave home for the city, to fight for the future of a young man they love.',
    runtimeMinutes: 135,
    rating: null,
    genres: ['Drama'],
    posterUrl: '/posters/the-four.webp',
    posterFocus: 0.152,
  },
  {
    id: 'spider-man',
    title: 'Spider-Man: Brand New Day',
    synopsis:
      'Nobody remembers Peter Parker, so he is Spider-Man full time. Then something in him starts to change.',
    runtimeMinutes: 145,
    rating: 'PG-13',
    genres: ['Action', 'Adventure'],
    posterUrl: '/posters/spider-man-brand-new-day.webp',
    posterFocus: 0.35,
  },
  {
    id: 'odyssey',
    title: 'The Odyssey',
    synopsis:
      'Ten years of war are over. Odysseus, king of Ithaca, still has to get home.',
    runtimeMinutes: 173,
    rating: 'R',
    genres: ['Adventure', 'Drama'],
    posterUrl: '/posters/the-odyssey.webp',
    posterFocus: 0.25,
  },
  {
    id: 'immortal-man',
    title: 'Peaky Blinders: The Immortal Man',
    synopsis:
      'Birmingham, 1940. The war brings Tommy Shelby back from exile to face his most destructive reckoning yet.',
    runtimeMinutes: 112,
    rating: 'R',
    genres: ['Crime', 'Drama'],
    posterUrl: '/posters/the-immortal-man.webp',
    posterFocus: 0.115,
  },
];

export const SCREENS = [
  { id: 'screen-1', name: 'Screen 1', format: 'IMAX' },
  { id: 'screen-2', name: 'Screen 2', format: null },
  { id: 'screen-3', name: 'The Lounge', format: 'VIP' },
];

/** In kobo. */
export const PRICES: Record<SeatType, number> = {
  standard: 400_000,
  vip: 800_000,
  couple: 600_000,
  wheelchair: 400_000,
};

/** Local start times, in Lagos. */
export const START_TIMES = ['12:15', '14:40', '17:10', '19:30', '21:45'];

/** Screen first. S standard, V VIP, C couple, W wheelchair, and a dot for an aisle. */
export const LAYOUT = [
  'WWSS.SSSS',
  'SSSS.SSSS',
  'SSSS.SSSS',
  'SSSS.SSSS',
  'SSSS.SSSS',
  'SSSS.SSSS',
  'VVVV.VVVV',
  'CCCC.CCCC',
];
