'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useModeStore } from '@/lib/store';
import type { Mode } from '@/lib/types';

export const menuKey = (mode: Mode, locationId: string) => [
  'menu',
  mode,
  locationId,
];
export const counterSalesKey = (mode: Mode) => ['counter-sales', mode];

export const useMenu = (locationId: string, refreshMs?: number) => {
  const mode = useModeStore((state) => state.mode);
  return useQuery({
    queryKey: menuKey(mode, locationId),
    queryFn: () => api.concessions.menu(mode, locationId),
    enabled: locationId !== '',
    refetchInterval: refreshMs,
  });
};

export const useCounterSales = (locationId: string, code: string) => {
  const mode = useModeStore((state) => state.mode);
  return useInfiniteQuery({
    queryKey: [...counterSalesKey(mode), locationId, code],
    queryFn: ({ pageParam }) =>
      api.concessions.sales(
        mode,
        { locationId, ...(code && { code }) },
        pageParam,
      ),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) =>
      meta.hasNextPage ? meta.page + 1 : undefined,
  });
};
