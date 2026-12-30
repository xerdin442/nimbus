'use client';

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { handlePlatformSignedOut, platformApi } from '@/lib/platform-api';

const PLATFORM_KEY = ['platform'];
const SESSION_KEY = [...PLATFORM_KEY, 'session'];
const DATA_KEY = [...PLATFORM_KEY, 'data'];

/** The signed-in platform admin; null when signed out. Apart from any cinema's session. */
export const usePlatformSession = () => {
  const queryClient = useQueryClient();

  useEffect(() => {
    handlePlatformSignedOut(() => {
      queryClient.setQueryData(SESSION_KEY, null);
      queryClient.removeQueries({ queryKey: DATA_KEY });
    });
    return () => handlePlatformSignedOut(() => {});
  }, [queryClient]);

  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: platformApi.session,
    staleTime: 60_000,
  });
};

/** Loads the admin after a call that signed them in. */
export const useEnterPlatform = () => {
  const queryClient = useQueryClient();
  return async () => {
    queryClient.setQueryData(SESSION_KEY, await platformApi.session());
  };
};

export const useLeavePlatform = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: platformApi.signOut,
    onSuccess: () => {
      queryClient.setQueryData(SESSION_KEY, null);
      queryClient.removeQueries({ queryKey: DATA_KEY });
    },
    onError: (error) =>
      toast.error('You’re still signed in', { description: error.message }),
  });
};

export const usePlatformAdmins = () =>
  useQuery({
    queryKey: [...DATA_KEY, 'admins'],
    queryFn: platformApi.admins,
  });

export const usePlatformPlans = () =>
  useQuery({
    queryKey: [...DATA_KEY, 'plans'],
    queryFn: platformApi.plans,
  });

/** Keeps the last results up while the next ones load. */
export const usePlatformCinemas = (search: string) =>
  useInfiniteQuery({
    queryKey: [...DATA_KEY, 'cinemas', 'list', search],
    queryFn: ({ pageParam }) => platformApi.cinemas(search, pageParam),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) =>
      meta.hasNextPage ? meta.page + 1 : undefined,
    placeholderData: keepPreviousData,
  });

export const usePlatformCinema = (id: string) =>
  useQuery({
    queryKey: [...DATA_KEY, 'cinemas', id],
    queryFn: () => platformApi.cinema(id),
  });

export const usePlatformPayments = () =>
  useInfiniteQuery({
    queryKey: [...DATA_KEY, 'payments'],
    queryFn: ({ pageParam }) => platformApi.payments(pageParam),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) =>
      meta.hasNextPage ? meta.page + 1 : undefined,
  });

export const usePlatformLogs = () =>
  useInfiniteQuery({
    queryKey: [...DATA_KEY, 'logs'],
    queryFn: ({ pageParam }) => platformApi.logs(pageParam),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) =>
      meta.hasNextPage ? meta.page + 1 : undefined,
  });

/** A change to the admins, plans, cinemas or payments. The lists and the activity all reload. */
export const usePlatformChange = <I, T>(
  change: (input: I) => Promise<T>,
  onDone: (result: T, input: I) => void,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async (result, input) => {
      await queryClient.invalidateQueries({ queryKey: DATA_KEY });
      onDone(result, input);
    },
    // Someone else may have dealt with it first, or the reason it fails may be new.
    onError: () =>
      void queryClient.invalidateQueries({
        queryKey: [...DATA_KEY, 'payments'],
      }),
  });
};
