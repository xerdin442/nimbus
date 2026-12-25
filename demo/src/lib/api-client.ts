import type {
  Location,
  Movie,
  Reservation,
  ReservationInput,
  SeatMap,
  Showtime,
} from './types';

export class ApiError extends Error {
  constructor(
    /** 0 when the server could not be reached. */
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const send = async (path: string, init: RequestInit): Promise<Response> => {
  // The build drops this branch, and the sample data with it, unless the demo is switched on.
  if (process.env.NEXT_PUBLIC_MOCK_API === 'true') {
    const { handleMockRequest } = await import('@/mocks/server');
    return handleMockRequest(path, init);
  }
  try {
    return await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError(0, 'network_error', 'Could not reach the server');
  }
};

const request = async <T>(
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<T> => {
  const res = await send(
    path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(body),
        },
  );
  const answer = (await res.json().catch(() => null)) as {
    data?: T;
    error?: { code?: string; message?: string };
  } | null;
  if (!res.ok || !answer?.data) {
    throw new ApiError(
      res.status,
      answer?.error?.code ?? 'unknown_error',
      answer?.error?.message ?? 'Request failed',
    );
  }
  return answer.data;
};

export const api = {
  locations: () => request<Location[]>('/locations'),
  movies: (locationId: string) =>
    request<Movie[]>(`/locations/${locationId}/movies`),
  showtimes: (locationId: string, date: string) =>
    request<Showtime[]>(`/locations/${locationId}/showtimes?date=${date}`),
  showtime: (id: string) => request<Showtime>(`/showtimes/${id}`),
  seats: (showtimeId: string) =>
    request<SeatMap>(`/showtimes/${showtimeId}/seats`),
  /** The key makes a retry return the first reservation, not hold more seats. */
  reserve: (input: ReservationInput, idempotencyKey: string) =>
    request<Reservation>('/reservations', input, {
      'Idempotency-Key': idempotencyKey,
    }),
  reservation: (id: string) => request<Reservation>(`/reservations/${id}`),
  /** Where to send the customer to pay. */
  checkout: (id: string) =>
    request<{ authorizationUrl: string }>(`/reservations/${id}/checkout`, {}),
  cancel: (id: string) =>
    request<Reservation>(`/reservations/${id}/cancel`, {}),
};

/** Problems the customer can do something about. The rest get the same calm message. */
const MESSAGES: Record<string, string> = {
  network_error:
    'We couldn’t reach the cinema. Check your connection and try again.',
  seats_unavailable: 'Someone just took one of those seats. Pick again.',
  showtime_not_bookable: 'Ticket sales for this showing have closed.',
  reservation_not_payable:
    'These seats are no longer being held. Pick your seats again.',
  rate_limit_exceeded: 'We’re very busy. Wait a minute, then try again.',
};

export const errorMessage = (error: unknown): string =>
  (error instanceof ApiError && MESSAGES[error.code]) ||
  'Something went wrong on our side. Try again in a moment.';
