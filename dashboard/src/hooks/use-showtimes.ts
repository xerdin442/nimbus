'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useModeStore } from '@/lib/store';
import type { Mode } from '@/lib/types';

/** Starts the key of every list and showtime, so one refresh covers them all. */
export const showtimesKey = (mode: Mode) => ['showtimes', mode];

/** Kept apart from the rest: a showtime that stops being published has no seats to reload. */
export const showtimeSeatsKey = (mode: Mode, id: string) => [
  'showtime-seats',
  mode,
  id,
];

/** One day at a location. Waits until both are known. */
export const useShowtimes = (
  locationId: string,
  date: string,
  refreshMs?: number,
) => {
  const mode = useModeStore((state) => state.mode);
  return useQuery({
    queryKey: [...showtimesKey(mode), 'day', locationId, date],
    queryFn: () => api.showtimes.list(mode, locationId, date),
    enabled: locationId !== '' && date !== '',
    refetchInterval: refreshMs,
  });
};

export const useShowtime = (id: string) => {
  const mode = useModeStore((state) => state.mode);
  return useQuery({
    queryKey: [...showtimesKey(mode), 'one', id],
    queryFn: () => api.showtimes.get(mode, id),
  });
};

export const useShowtimeSeats = (
  id: string,
  isPublished: boolean,
  refreshMs?: number,
) => {
  const mode = useModeStore((state) => state.mode);
  return useQuery({
    queryKey: showtimeSeatsKey(mode, id),
    queryFn: () => api.showtimes.seats(mode, id),
    enabled: isPublished,
    refetchInterval: refreshMs,
  });
};

export const ORGANIZATION_SETTINGS_KEY = ['organization-settings'];

/** Ads and cleanup times, which decide how long a showing keeps its screen. */
export const useOrganizationSettings = () =>
  useQuery({
    queryKey: ORGANIZATION_SETTINGS_KEY,
    queryFn: api.organization.settings,
  });
