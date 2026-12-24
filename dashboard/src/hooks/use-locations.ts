'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const LOCATIONS_KEY = ['locations'];
export const locationKey = (id: string) => ['location', id];
export const screensKey = (locationId: string) => ['screens', locationId];
export const screenKey = (id: string) => ['screen', id];
export const layoutKey = (screenId: string) => ['layout', screenId];

export const useLocations = (archived: boolean) =>
  useQuery({
    queryKey: [...LOCATIONS_KEY, archived],
    queryFn: () => api.locations.list(archived),
  });

/** Waits while the id is empty. */
export const useLocation = (id: string) =>
  useQuery({
    queryKey: locationKey(id),
    queryFn: () => api.locations.get(id),
    enabled: id !== '',
  });

export const useScreens = (locationId: string) =>
  useQuery({
    queryKey: screensKey(locationId),
    queryFn: () => api.screens.list(locationId),
  });

export const useScreen = (id: string) =>
  useQuery({ queryKey: screenKey(id), queryFn: () => api.screens.get(id) });

/** Waits while the id is empty. */
export const useSeatLayout = (screenId: string) =>
  useQuery({
    queryKey: layoutKey(screenId),
    queryFn: () => api.screens.layout(screenId),
    enabled: screenId !== '',
  });
