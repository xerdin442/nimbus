import { addDays, findClash, localDate, scheduleFor } from '@/lib/schedule';
import { emptyGrid } from '@/lib/seat-grid';
import type {
  ApiKeyType,
  LocationInput,
  Mode,
  MovieInput,
  SaleInput,
  ScanInput,
  ScreenInput,
  SeatLayoutInput,
  ShowtimeInput,
  SignupInput,
} from '@/lib/types';
import { TMDB_MOVIES } from './movies';
import {
  layoutFor,
  refunded,
  reservationsFor,
  soldAtCounter,
  takenSeats,
} from './reservations';
import {
  extendProgramme,
  HISTORY_DAYS,
  type MockShowtime,
  pricesFor,
  recentShowtimes,
  seatKey,
  SETTINGS,
} from './showtimes';
import { reportCsv, reportFor } from './reports';
import { sampleTickets, scanTicket } from './tickets';
import { buildLayout, type MockData, type MockUser, seedData } from './data';

/**
 * A stand-in for the API that runs in the browser, for trying the dashboard without a backend. It
 * follows the API's rules closely enough for every screen to behave, and never sends or keeps
 * anything secret that is typed into it.
 */

// Change the version when the shape of MockData changes, so old saved data is replaced.
const STORAGE_KEY = 'nimbus-mock-7';
const LATENCY_MS = process.env.NODE_ENV === 'test' ? 0 : 220;
const PLAN_LIMITS = { 'locations.max': 3, 'screens.max': 15 } as const;

const fallback = { value: null as string | null };
const storage = () => (typeof window === 'undefined' ? null : localStorage);

const load = (): MockData => {
  const saved = storage()?.getItem(STORAGE_KEY) ?? fallback.value;
  const data = saved ? (JSON.parse(saved) as MockData) : seedData();
  extendProgramme(data);
  return data;
};

const save = (data: MockData) => {
  const value = JSON.stringify(data);
  fallback.value = value;
  storage()?.setItem(STORAGE_KEY, value);
};

/** Back to the sample data, signed out. */
export const resetMockData = () => {
  fallback.value = null;
  storage()?.removeItem(STORAGE_KEY);
};

class MockError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}
const notFound = (what: string) =>
  new MockError(404, 'NotFound', `${what} not found`);

interface Context {
  data: MockData;
  params: string[];
  query: URLSearchParams;
  body: unknown;
  mode: Mode;
}
type SignedInContext = Context & { user: MockUser };

/** `status` when it isn't 200. */
interface Reply {
  status?: number;
  data?: unknown;
  meta?: unknown;
  csv?: string;
}

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const tokensFor = (user: MockUser) => ({
  accessToken: `mock:${user.id}`,
  expiresIn: 900,
});

const signIn = (data: MockData, user: MockUser): Reply => {
  data.signedInAs = user.id;
  return { data: { tokens: tokensFor(user) } };
};

const organizationOf = ({ data, user }: SignedInContext) =>
  data.organizations.find(({ id }) => id === user.organizationId)!;

const refreshVerification = (context: SignedInContext) => {
  const { verification } = organizationOf(context);
  if (
    !verification.isVerified &&
    verification.paymentConfig.live &&
    verification.mailConfig
  ) {
    verification.isVerified = true;
    verification.verifiedAt = now();
  }
  return { data: { isVerified: verification.isVerified } };
};

const requireManager = ({ user }: SignedInContext) => {
  if (user.role === 'staff') {
    throw new MockError(
      403,
      'insufficient_role',
      'Your role can’t make this change',
    );
  }
};

const requireOwner = ({ user }: SignedInContext) => {
  if (user.role !== 'owner') {
    throw new MockError(403, 'insufficient_role', 'Only owners can do this');
  }
};

const requireAllLocations = ({ user }: SignedInContext) => {
  if (user.locationIds.length) {
    throw new MockError(
      403,
      'location_forbidden',
      'Only members with access to all locations can do this',
    );
  }
};

const findLocation = ({ data, user }: SignedInContext, locationId: string) => {
  if (user.locationIds.length && !user.locationIds.includes(locationId)) {
    throw new MockError(
      403,
      'location_forbidden',
      'You do not have access to this location',
    );
  }
  const location = data.locations.find(
    (item) =>
      item.id === locationId && item.organizationId === user.organizationId,
  );
  if (!location) throw notFound('Location');
  return location;
};

const findScreen = (context: SignedInContext, screenId: string) => {
  const screen = context.data.screens.find(
    (item) =>
      item.id === screenId &&
      item.organizationId === context.user.organizationId,
  );
  if (!screen) throw notFound('Screen');
  findLocation(context, screen.locationId);
  return screen;
};

const requireRoom = (
  { data, user }: SignedInContext,
  key: keyof typeof PLAN_LIMITS,
) => {
  const items = key === 'locations.max' ? data.locations : data.screens;
  const current = items.filter(
    (item) => item.organizationId === user.organizationId && !item.archivedAt,
  ).length;
  const limit = PLAN_LIMITS[key];
  if (current >= limit) {
    throw new MockError(
      403,
      'plan_limit_reached',
      `Your plan allows ${limit} for ${key}`,
      { key, limit, current },
    );
  }
};

const findMovie = ({ data, user, mode }: SignedInContext, movieId: string) => {
  const movie = data.movies.find(
    (item) =>
      item.id === movieId &&
      item.organizationId === user.organizationId &&
      item.mode === mode,
  );
  if (!movie) throw notFound('Movie');
  return movie;
};

const addMovie = (
  { data, user, mode }: SignedInContext,
  input: MovieInput & { tmdbId: number | null },
): Reply => {
  const movie = {
    ...input,
    id: id(),
    organizationId: user.organizationId,
    mode,
    archivedAt: null,
  };
  data.movies.push(movie);
  return { status: 201, data: movie };
};

const findShowtime = (context: SignedInContext, showtimeId: string) => {
  const showtime = context.data.showtimes.find(
    (item) =>
      item.id === showtimeId &&
      item.organizationId === context.user.organizationId &&
      item.mode === context.mode,
  );
  if (!showtime) throw notFound('Showtime');
  findLocation(context, showtime.locationId);
  return showtime;
};

const viewShowtime = (context: SignedInContext, showtime: MockShowtime) => {
  const { data } = context;
  const { sold, held } = takenSeats(data, showtime);
  const { capacity } = layoutFor(data, showtime);
  return {
    ...showtime,
    currency: organizationOf(context).currency,
    movie: data.movies.find(({ id }) => id === showtime.movieId),
    screen: data.screens.find(({ id }) => id === showtime.screenId),
    seats: {
      available:
        showtime.status === 'draft' ? 0 : capacity - sold.length - held.length,
      held: held.length,
      sold: sold.length,
    },
  };
};

const requireFuture = (startsAt: string) => {
  if (Date.parse(startsAt) <= Date.now()) {
    throw new MockError(
      400,
      'showtime_in_past',
      'A showtime must start in the future',
    );
  }
};

const requireStatus = (
  { status }: MockShowtime,
  needed: MockShowtime['status'],
) => {
  if (status !== needed) {
    throw new MockError(
      409,
      `showtime_not_${needed}`,
      `This showtime must be ${needed}`,
    );
  }
};

const requireFreeScreen = (
  { data, mode }: SignedInContext,
  wanted: Pick<MockShowtime, 'screenId' | 'startsAt' | 'cleanupEndsAt'>,
  ownId?: string,
) => {
  const others = data.showtimes.filter(
    (item) =>
      item.id !== ownId &&
      item.screenId === wanted.screenId &&
      item.mode === mode &&
      item.status !== 'cancelled',
  );
  if (findClash(wanted, others)) {
    throw new MockError(
      409,
      'showtime_overlap',
      'This screen already has a showtime at that time',
    );
  }
};

const requireFeature = (context: SignedInContext, key: string) => {
  requireManager(context);
  if (!organizationOf(context).features.includes(key)) {
    throw new MockError(
      403,
      'feature_not_in_plan',
      `Your plan does not include ${key}`,
      { key },
    );
  }
};

const seatsOf = ({ data }: SignedInContext, showtime: MockShowtime) => {
  const { rows, columns, seats } = layoutFor(data, showtime);
  const { sold, held } = takenSeats(data, showtime);
  const taken = new Set([...sold, ...held]);
  return {
    rows,
    columns,
    seats: seats.map((seat) => ({
      ...seat,
      id: seatKey(seat),
      price: showtime.prices[seat.type] ?? 0,
      available: !taken.has(seatKey(seat)),
    })),
  };
};

const findReservation = (context: SignedInContext, reservationId: string) => {
  const showtime = context.data.showtimes.find(
    ({ id }) => id === reservationId.split('~')[0],
  );
  if (!showtime) throw notFound('Reservation');
  findShowtime(context, showtime.id);
  const reservation = reservationsFor(context.data, showtime).find(
    ({ id }) => id === reservationId,
  );
  if (!reservation) throw notFound('Reservation');
  return reservation;
};

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name);

type Route<C> = [method: string, path: RegExp, handler: (context: C) => Reply];

const publicRoutes: Route<Context>[] = [
  [
    'POST',
    /^\/auth\/login$/,
    ({ data, body }) => {
      const { email } = body as { email: string };
      const user = data.users.find(
        (item) => item.email === email.trim().toLowerCase(),
      );
      if (!user) {
        throw new MockError(
          401,
          'invalid_credentials',
          'Invalid email or password',
        );
      }
      return signIn(data, user);
    },
  ],
  [
    'POST',
    /^\/auth\/signup$/,
    ({ data, body }) => {
      const { name, email, organization } = body as SignupInput;
      const address = email.trim().toLowerCase();
      if (data.users.some((user) => user.email === address)) {
        throw new MockError(
          409,
          'email_already_exists',
          'An account with this email already exists',
        );
      }
      const organizationId = id();
      const user: MockUser = {
        id: id(),
        organizationId,
        name,
        email: address,
        emailVerifiedAt: null,
        role: 'owner',
        locationIds: [],
      };
      data.organizations.push({
        ...organization,
        id: organizationId,
        slug: organizationId,
        subscription: null,
        features: [],
        verification: {
          isVerified: false,
          verifiedAt: null,
          paymentConfig: { test: null, live: null },
          mailConfig: null,
        },
      });
      data.users.push(user);
      return { ...signIn(data, user), status: 201 };
    },
  ],
  [
    'POST',
    /^\/auth\/refresh$/,
    ({ data }) => {
      const user = data.users.find((item) => item.id === data.signedInAs);
      return user ? { data: tokensFor(user) } : { status: 401 };
    },
  ],
  [
    'POST',
    /^\/auth\/logout$/,
    ({ data }) => {
      data.signedInAs = null;
      return { status: 204 };
    },
  ],
  ['POST', /^\/auth\/password\/forgot$/, () => ({ status: 202 })],
  // Links in emails can't be real here, so their tokens never are.
  [
    'POST',
    /^\/auth\/(password\/reset|email\/verify|invitations\/accept)$/,
    () => {
      throw new MockError(
        404,
        'mock_unavailable',
        'Email links don’t work in the demo.',
      );
    },
  ],
];

const routes: Route<SignedInContext>[] = [
  [
    'GET',
    /^\/auth\/me$/,
    (context) => {
      const { user } = context;
      const { id, name, slug, verification } = organizationOf(context);
      return {
        data: {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            emailVerifiedAt: user.emailVerifiedAt,
          },
          organization: {
            id,
            name,
            slug,
            isVerified: verification.isVerified,
            role: user.role,
            locationIds: user.locationIds,
          },
        },
      };
    },
  ],
  ['POST', /^\/auth\/email\/resend$/, () => ({ status: 202 })],
  [
    'GET',
    /^\/auth\/sessions$/,
    () => ({
      data: [
        {
          id: 'this-device',
          userAgent: navigator.userAgent,
          ipAddress: null,
          lastUsedAt: now(),
          createdAt: now(),
          current: true,
        },
      ],
    }),
  ],
  [
    'GET',
    /^\/dashboard\/organization$/,
    (context) => ({ data: organizationOf(context) }),
  ],
  [
    'GET',
    /^\/dashboard\/billing$/,
    (context) => {
      requireOwner(context);
      const { subscription } = organizationOf(context);
      return {
        data: { subscription: subscription && { status: subscription } },
      };
    },
  ],
  [
    'PUT',
    /^\/dashboard\/payments\/config$/,
    (context) => {
      requireOwner(context);
      organizationOf(context).verification.paymentConfig[context.mode] =
        'verified';
      return refreshVerification(context);
    },
  ],
  [
    'PUT',
    /^\/dashboard\/emails\/config$/,
    (context) => {
      requireOwner(context);
      organizationOf(context).verification.mailConfig = 'verified';
      return refreshVerification(context);
    },
  ],
  [
    'GET',
    /^\/dashboard\/api-keys$/,
    (context) => {
      requireOwner(context);
      const { data, user, mode } = context;
      return {
        data: data.apiKeys.filter(
          (key) =>
            key.organizationId === user.organizationId &&
            key.livemode === (mode === 'live'),
        ),
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/api-keys$/,
    (context) => {
      requireOwner(context);
      const { data, user, mode, body } = context;
      const { type } = body as { type: ApiKeyType };
      const prefix = `${type === 'secret' ? 'sk' : 'pk'}_${mode}_`;
      const secret = `demo${id().replaceAll('-', '').slice(0, 28)}`;
      const key = {
        id: id(),
        organizationId: user.organizationId,
        type,
        livemode: mode === 'live',
        prefix,
        last4: secret.slice(-4),
        revokedAt: null,
        createdAt: now(),
      };
      data.apiKeys.push(key);
      return { status: 201, data: { ...key, key: prefix + secret } };
    },
  ],

  [
    'GET',
    /^\/dashboard\/locations$/,
    ({ data, user, query }) => ({
      data: data.locations
        .filter(
          (item) =>
            item.organizationId === user.organizationId &&
            Boolean(item.archivedAt) === (query.get('archived') === 'true') &&
            (!user.locationIds.length || user.locationIds.includes(item.id)),
        )
        .sort(byName),
    }),
  ],
  [
    'POST',
    /^\/dashboard\/locations$/,
    (context) => {
      requireManager(context);
      requireAllLocations(context);
      requireRoom(context, 'locations.max');
      const location = {
        phone: null,
        ...(context.body as LocationInput),
        id: id(),
        organizationId: context.user.organizationId,
        archivedAt: null,
      };
      context.data.locations.push(location);
      return { status: 201, data: location };
    },
  ],
  [
    'GET',
    /^\/dashboard\/locations\/([^/]+)$/,
    (context) => ({ data: findLocation(context, context.params[0]) }),
  ],
  [
    'PATCH',
    /^\/dashboard\/locations\/([^/]+)$/,
    (context) => {
      requireManager(context);
      const location = findLocation(context, context.params[0]);
      return { data: Object.assign(location, context.body) };
    },
  ],
  [
    'POST',
    /^\/dashboard\/locations\/([^/]+)\/(archive|unarchive)$/,
    (context) => {
      const [locationId, action] = context.params;
      requireManager(context);
      requireAllLocations(context);
      const location = findLocation(context, locationId);
      if (action === 'unarchive') requireRoom(context, 'locations.max');
      location.archivedAt = action === 'archive' ? now() : null;
      return { data: location };
    },
  ],

  [
    'GET',
    /^\/dashboard\/locations\/([^/]+)\/screens$/,
    (context) => {
      const { id } = findLocation(context, context.params[0]);
      return {
        data: context.data.screens
          .filter(({ locationId }) => locationId === id)
          .sort(byName),
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/locations\/([^/]+)\/screens$/,
    (context) => {
      requireManager(context);
      const location = findLocation(context, context.params[0]);
      if (location.archivedAt) {
        throw new MockError(
          409,
          'location_archived',
          'Unarchive the location before adding screens',
        );
      }
      requireRoom(context, 'screens.max');
      const screen = {
        format: null,
        ...(context.body as ScreenInput),
        id: id(),
        organizationId: context.user.organizationId,
        locationId: location.id,
        archivedAt: null,
      };
      context.data.screens.push(screen);
      return { status: 201, data: screen };
    },
  ],
  [
    'GET',
    /^\/dashboard\/screens\/([^/]+)$/,
    (context) => ({ data: findScreen(context, context.params[0]) }),
  ],
  [
    'PATCH',
    /^\/dashboard\/screens\/([^/]+)$/,
    (context) => {
      requireManager(context);
      const screen = findScreen(context, context.params[0]);
      return { data: Object.assign(screen, context.body) };
    },
  ],
  [
    'POST',
    /^\/dashboard\/screens\/([^/]+)\/(archive|unarchive)$/,
    (context) => {
      const [screenId, action] = context.params;
      requireManager(context);
      const screen = findScreen(context, screenId);
      if (action === 'unarchive') requireRoom(context, 'screens.max');
      screen.archivedAt = action === 'archive' ? now() : null;
      return { data: screen };
    },
  ],
  [
    'GET',
    /^\/dashboard\/screens\/([^/]+)\/layout$/,
    (context) => {
      const { id } = findScreen(context, context.params[0]);
      return { data: context.data.layouts[id] ?? null };
    },
  ],
  [
    'PUT',
    /^\/dashboard\/screens\/([^/]+)\/layout$/,
    (context) => {
      requireManager(context);
      const { data, params, body } = context;
      const screen = findScreen(context, params[0]);
      const { rows, columns, seats, skipRowLetters } = body as SeatLayoutInput;
      const grid = emptyGrid(rows, columns);
      for (const { row, column, type } of seats) grid[row][column] = type;

      const previous = data.layouts[screen.id];
      if (previous) data.oldLayouts.push(previous);
      const layout = buildLayout(
        id(),
        (previous?.version ?? 0) + 1,
        grid,
        skipRowLetters,
      );
      data.layouts[screen.id] = layout;
      return { data: layout };
    },
  ],

  [
    'GET',
    /^\/dashboard\/movies$/,
    ({ data, user, mode, query }) => {
      const page = Number(query.get('page') ?? 1);
      const limit = Number(query.get('limit') ?? 20);
      const movies = data.movies
        .filter(
          (item) =>
            item.organizationId === user.organizationId &&
            item.mode === mode &&
            Boolean(item.archivedAt) === (query.get('archived') === 'true'),
        )
        .reverse();
      return {
        data: movies.slice((page - 1) * limit, page * limit),
        meta: {
          total: movies.length,
          page,
          hasNextPage: page * limit < movies.length,
        },
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/movies$/,
    (context) => {
      requireManager(context);
      return addMovie(context, {
        ...(context.body as MovieInput),
        tmdbId: null,
      });
    },
  ],
  [
    'GET',
    /^\/dashboard\/movies\/import\/tmdb$/,
    (context) => {
      requireFeature(context, 'tmdb_import');
      const words = context.query.get('query')!.trim().toLowerCase();
      return {
        data: TMDB_MOVIES.filter(({ movie }) =>
          movie.title.toLowerCase().includes(words),
        ).map(({ tmdbId, releaseDate, movie }) => ({
          tmdbId,
          releaseDate,
          title: movie.title,
          overview: movie.synopsis,
          posterUrl: movie.posterUrl,
        })),
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/movies\/import\/tmdb$/,
    (context) => {
      requireFeature(context, 'tmdb_import');
      const { tmdbId } = context.body as { tmdbId: number };
      const { data, user, mode } = context;
      const existing = data.movies.find(
        (item) =>
          item.tmdbId === tmdbId &&
          item.organizationId === user.organizationId &&
          item.mode === mode,
      );
      if (existing) {
        throw new MockError(
          409,
          'movie_already_imported',
          'This movie was already imported',
          { movieId: existing.id },
        );
      }
      const found = TMDB_MOVIES.find((item) => item.tmdbId === tmdbId);
      if (!found) throw notFound('Movie');
      return addMovie(context, { ...found.movie, tmdbId });
    },
  ],
  [
    'GET',
    /^\/dashboard\/movies\/([^/]+)$/,
    (context) => ({ data: findMovie(context, context.params[0]) }),
  ],
  [
    'PATCH',
    /^\/dashboard\/movies\/([^/]+)$/,
    (context) => {
      requireManager(context);
      const movie = findMovie(context, context.params[0]);
      return { data: Object.assign(movie, context.body) };
    },
  ],
  [
    'POST',
    /^\/dashboard\/movies\/([^/]+)\/(archive|unarchive)$/,
    (context) => {
      const [movieId, action] = context.params;
      requireManager(context);
      requireAllLocations(context);
      const movie = findMovie(context, movieId);
      movie.archivedAt = action === 'archive' ? now() : null;
      return { data: movie };
    },
  ],

  ['GET', /^\/dashboard\/organization\/settings$/, () => ({ data: SETTINGS })],
  [
    'GET',
    /^\/dashboard\/showtimes$/,
    (context) => {
      const { data, query, mode } = context;
      const { id, timezone } = findLocation(context, query.get('locationId')!);
      return {
        data: data.showtimes
          .filter(
            (item) =>
              item.locationId === id &&
              item.mode === mode &&
              localDate(timezone, new Date(item.startsAt)) ===
                query.get('date'),
          )
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
          .map((item) => viewShowtime(context, item)),
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/showtimes$/,
    (context) => {
      requireManager(context);
      const { screenId, movieId, startsAt, prices } =
        context.body as ShowtimeInput;
      requireFuture(startsAt);
      const { data, user, mode } = context;
      const { locationId } = findScreen(context, screenId);
      const movie = findMovie(context, movieId);
      const layout = data.layouts[screenId];
      if (!layout) {
        throw new MockError(
          409,
          'layout_required',
          'Save a seat layout for this screen before scheduling showtimes',
        );
      }
      const showtime: MockShowtime = {
        id: id(),
        organizationId: user.organizationId,
        mode,
        locationId,
        screenId,
        movieId,
        layoutId: layout.id,
        ...scheduleFor(new Date(startsAt), movie.runtimeMinutes, SETTINGS),
        status: 'draft',
        prices: pricesFor(layout, prices),
        booked: null,
        cancelledAt: null,
      };
      requireFreeScreen(context, showtime);
      data.showtimes.push(showtime);
      return { status: 201, data: showtime };
    },
  ],
  [
    'GET',
    /^\/dashboard\/showtimes\/([^/]+)$/,
    (context) => ({
      data: viewShowtime(context, findShowtime(context, context.params[0])),
    }),
  ],
  [
    'PATCH',
    /^\/dashboard\/showtimes\/([^/]+)$/,
    (context) => {
      requireManager(context);
      const showtime = findShowtime(context, context.params[0]);
      requireStatus(showtime, 'draft');
      const { startsAt, prices } = context.body as ShowtimeInput;
      requireFuture(startsAt);
      const moved = (at: string) =>
        new Date(
          Date.parse(at) + Date.parse(startsAt) - Date.parse(showtime.startsAt),
        ).toISOString();
      const changes = {
        startsAt: moved(showtime.startsAt),
        endsAt: moved(showtime.endsAt),
        cleanupEndsAt: moved(showtime.cleanupEndsAt),
        prices: pricesFor(layoutFor(context.data, showtime), prices),
      };
      requireFreeScreen(context, { ...showtime, ...changes }, showtime.id);
      return { data: Object.assign(showtime, changes) };
    },
  ],
  [
    'POST',
    /^\/dashboard\/showtimes\/([^/]+)\/(publish|unpublish|cancel)$/,
    (context) => {
      requireManager(context);
      const [showtimeId, action] = context.params;
      const showtime = findShowtime(context, showtimeId);
      if (action === 'publish') {
        requireStatus(showtime, 'draft');
        requireFuture(showtime.startsAt);
        showtime.status = 'published';
      } else if (action === 'unpublish') {
        requireStatus(showtime, 'published');
        const { sold, held } = takenSeats(context.data, showtime);
        if (sold.length + held.length) {
          throw new MockError(
            409,
            'showtime_has_reservations',
            'Showtimes with reservations can be cancelled, not unpublished',
          );
        }
        showtime.status = 'draft';
      } else {
        if (showtime.status === 'cancelled') {
          throw new MockError(
            409,
            'showtime_cancelled',
            'This showtime is already cancelled',
          );
        }
        showtime.status = 'cancelled';
        showtime.cancelledAt = now();
      }
      return { data: showtime };
    },
  ],
  [
    'GET',
    /^\/dashboard\/showtimes\/([^/]+)\/seats$/,
    (context) => {
      const showtime = findShowtime(context, context.params[0]);
      if (showtime.status !== 'published') throw notFound('Showtime');
      return { data: seatsOf(context, showtime) };
    },
  ],

  [
    'GET',
    /^\/dashboard\/reservations$/,
    ({ data, user, mode, query }) => {
      const page = Number(query.get('page') ?? 1);
      const limit = Number(query.get('limit') ?? 20);
      const wants = (name: string, value: string | null) =>
        !query.has(name) || query.get(name) === value;
      const showtimes = query.has('showtimeId')
        ? data.showtimes
        : recentShowtimes(data);
      const found = showtimes
        .filter(
          (item) =>
            item.organizationId === user.organizationId &&
            item.mode === mode &&
            wants('showtimeId', item.id) &&
            (!user.locationIds.length ||
              user.locationIds.includes(item.locationId)),
        )
        .flatMap((showtime) =>
          reservationsFor(data, showtime).map((item) => ({ item, showtime })),
        )
        .filter(
          ({ item }) =>
            wants('status', item.status) &&
            wants('code', item.code) &&
            wants('email', item.customerEmail) &&
            wants('phone', item.customerPhone),
        )
        .sort((a, b) => b.item.createdAt.localeCompare(a.item.createdAt));
      return {
        data: found
          .slice((page - 1) * limit, page * limit)
          .map(({ item, showtime }) => ({
            ...item,
            showtime,
            movieTitle: data.movies.find(({ id }) => id === showtime.movieId)!
              .title,
          })),
        meta: {
          total: found.length,
          page,
          hasNextPage: page * limit < found.length,
        },
      };
    },
  ],
  [
    'POST',
    /^\/dashboard\/reservations\/box-office$/,
    (context) => {
      const { data, mode } = context;
      const input = context.body as SaleInput;
      if (mode === 'live' && !organizationOf(context).verification.isVerified) {
        throw new MockError(
          403,
          'org_not_verified',
          'Connect your live Paystack key and an email provider to use live mode',
        );
      }
      const showtime = findShowtime(context, input.showtimeId);
      if (showtime.status !== 'published' || showtime.endsAt <= now()) {
        throw new MockError(
          409,
          'showtime_not_bookable',
          'This showtime is not on sale',
        );
      }
      const wanted = seatsOf(context, showtime).seats.filter(({ id }) =>
        input.seatIds.includes(id),
      );
      const gone = wanted.filter(({ available }) => !available);
      if (gone.length) {
        throw new MockError(
          409,
          'seats_unavailable',
          'One or more seats are no longer available',
          { seatIds: gone.map(({ id }) => id) },
        );
      }
      const sale = soldAtCounter(data, showtime, input, wanted);
      data.sales.push(sale);
      return { status: 201, data: sale };
    },
  ],
  [
    'GET',
    /^\/dashboard\/reservations\/([^/]+)$/,
    (context) => ({ data: findReservation(context, context.params[0]) }),
  ],
  [
    'POST',
    /^\/dashboard\/reservations\/([^/]+)\/refund$/,
    (context) => {
      requireManager(context);
      const reservation = findReservation(context, context.params[0]);
      const { id, status, refund } = reservation;
      if (status !== 'confirmed' && refund?.status !== 'failed') {
        throw new MockError(
          409,
          'reservation_not_refundable',
          `Only confirmed reservations can be refunded; this one is ${status}`,
        );
      }
      context.data.reservationChanges[id] = refunded(
        reservation,
        'requested',
        now(),
      );
      return { data: findReservation(context, id) };
    },
  ],

  [
    'POST',
    /^\/dashboard\/tickets\/scan$/,
    (context) => {
      const input = context.body as ScanInput;
      findLocation(context, input.locationId);
      return {
        data: scanTicket(context.data, context.user, context.mode, input),
      };
    },
  ],
  [
    'GET',
    /^\/dashboard\/reports\/(summary|showtimes|export)$/,
    (context) => {
      const { query, params, mode } = context;
      const [kind] = params;
      if (kind === 'export') requireFeature(context, 'reports.export');
      requireManager(context);
      if (mode !== 'live') {
        throw new MockError(
          403,
          'reports_live_only',
          'Reports are available in live mode only',
        );
      }
      const location = findLocation(context, query.get('locationId')!);
      const startDate = query.get('startDate')!;
      const endDate = query.get('endDate')!;
      const earliest = addDays(
        localDate(location.timezone, new Date()),
        -HISTORY_DAYS,
      );
      if (startDate < earliest) {
        throw new MockError(
          403,
          'report_history_limited',
          `Your plan keeps ${HISTORY_DAYS} days of report history`,
          { days: HISTORY_DAYS, earliest },
        );
      }

      const report = reportFor(
        context.data,
        location,
        { startDate, endDate },
        organizationOf(context).currency,
      );
      if (kind === 'export') return { csv: reportCsv(report, location) };
      if (kind === 'summary') return { data: report.summary };
      const page = Number(query.get('page') ?? 1);
      const limit = Number(query.get('limit') ?? 20);
      return {
        data: report.rows.slice((page - 1) * limit, page * limit),
        meta: {
          total: report.rows.length,
          page,
          hasNextPage: page * limit < report.rows.length,
        },
      };
    },
  ],
  // Not in the API: something to scan while trying the demo.
  [
    'GET',
    /^\/demo\/tickets$/,
    (context) => {
      const { data, user, mode, query } = context;
      const { id } = findLocation(context, query.get('locationId')!);
      return { data: sampleTickets(data, user, { mode, locationId: id }) };
    },
  ],
];

const match = <C>(table: Route<C>[], method: string, path: string) => {
  for (const [routeMethod, pattern, handler] of table) {
    const found = routeMethod === method ? pattern.exec(path) : null;
    if (found) return { handler, params: found.slice(1) };
  }
  return null;
};

const respond = (method: string, url: URL, init: RequestInit): Reply => {
  const data = load();
  const headers = new Headers(init.headers);
  const context = {
    data,
    query: url.searchParams,
    body: init.body ? (JSON.parse(init.body as string) as unknown) : undefined,
    mode: headers.get('X-Nimbus-Mode') === 'test' ? 'test' : 'live',
  } as const;

  const open = match(publicRoutes, method, url.pathname);
  let reply: Reply;
  if (open) {
    reply = open.handler({ ...context, params: open.params });
  } else {
    const token = headers.get('Authorization')?.replace('Bearer mock:', '');
    const user = data.users.find((item) => item.id === token);
    if (!user || user.id !== data.signedInAs) {
      throw new MockError(401, 'Unauthorized', 'Sign in to continue');
    }
    const route = match(routes, method, url.pathname);
    if (!route) throw notFound('Route');
    reply = route.handler({ ...context, params: route.params, user });
  }

  if (method !== 'GET') save(data);
  return reply;
};

export const handleMockRequest = async (
  path: string,
  init: RequestInit,
): Promise<Response> => {
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
  try {
    const url = new URL(path, 'http://mock.invalid');
    const {
      status = 200,
      data,
      meta,
      csv,
    } = respond(init.method ?? 'GET', url, init);
    if (csv !== undefined) {
      return new Response(csv, { headers: { 'Content-Type': 'text/csv' } });
    }
    return data === undefined
      ? new Response(null, { status })
      : Response.json({ data, meta }, { status });
  } catch (error) {
    if (!(error instanceof MockError)) throw error;
    const { status, code, message, details } = error;
    return Response.json({ error: { code, message, details } }, { status });
  }
};
