import type { Mode } from '@/lib/types';
import type { MockData, MockUser } from './data';

/** What every part of the mock API shares: errors, permissions and answers. */

export class MockError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}
export const notFound = (what: string) =>
  new MockError(404, 'NotFound', `${what} not found`);

export interface Context {
  data: MockData;
  params: string[];
  query: URLSearchParams;
  body: unknown;
  mode: Mode;
}
export type SignedInContext = Context & { user: MockUser };

/** `status` when it isn't 200. */
export interface Reply {
  status?: number;
  data?: unknown;
  meta?: unknown;
  csv?: string;
  /** Fails the request but keeps the changes, where throwing drops them. */
  error?: MockError;
}

export const now = () => new Date().toISOString();
export const id = () => crypto.randomUUID();
export type Route<C> = [
  method: string,
  path: RegExp,
  handler: (context: C) => Reply,
];

export const organizationOf = ({ data, user }: SignedInContext) =>
  data.organizations.find(({ id }) => id === user.organizationId)!;

export const requireManager = ({ user }: SignedInContext) => {
  if (user.role === 'staff') {
    throw new MockError(
      403,
      'insufficient_role',
      'Your role can’t make this change',
    );
  }
};

export const requireOwner = ({ user }: SignedInContext) => {
  if (user.role !== 'owner') {
    throw new MockError(403, 'insufficient_role', 'Only owners can do this');
  }
};

export const requireAllLocations = ({ user }: SignedInContext) => {
  if (user.locationIds.length) {
    throw new MockError(
      403,
      'location_forbidden',
      'Only members with access to all locations can do this',
    );
  }
};

export const findLocation = (
  { data, user }: SignedInContext,
  locationId: string,
) => {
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

/** `current` is how many there are already. */
export const requireBelow = (key: string, limit: number, current: number) => {
  if (current >= limit) {
    throw new MockError(
      403,
      'plan_limit_reached',
      `Your plan allows ${limit} for ${key}`,
      { key, limit, current },
    );
  }
};

export const pageOf = <T>(items: T[], query: URLSearchParams): Reply => {
  const page = Number(query.get('page') ?? 1);
  const limit = Number(query.get('limit') ?? 20);
  return {
    data: items.slice((page - 1) * limit, page * limit),
    meta: {
      total: items.length,
      page,
      hasNextPage: page * limit < items.length,
    },
  };
};
