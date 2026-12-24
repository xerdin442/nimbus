'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useModeStore } from '@/lib/store';
import type { Mode, ReservationFilters } from '@/lib/types';

const LIVE_REFRESH_MS = 10_000;

/** Starts the key of every list and reservation, so one refresh covers them all. */
export const reservationsKey = (mode: Mode) => ['reservations', mode];

export const useReservations = (
  filters: ReservationFilters,
  enabled: boolean,
) => {
  const mode = useModeStore((state) => state.mode);
  return useInfiniteQuery({
    queryKey: [...reservationsKey(mode), 'list', filters],
    queryFn: ({ pageParam }) => api.reservations.list(mode, filters, pageParam),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) =>
      meta.hasNextPage ? meta.page + 1 : undefined,
    enabled,
    // The last list stays while the next filter loads, but never across modes.
    placeholderData: (previous, query) =>
      query?.queryKey[1] === mode ? previous : undefined,
  });
};

/** Kept fresh while someone is still paying. */
export const useReservation = (id: string) => {
  const mode = useModeStore((state) => state.mode);
  return useQuery({
    queryKey: [...reservationsKey(mode), 'one', id],
    queryFn: () => api.reservations.get(mode, id),
    refetchInterval: ({ state }) =>
      state.data?.status === 'pending' && LIVE_REFRESH_MS,
  });
};
