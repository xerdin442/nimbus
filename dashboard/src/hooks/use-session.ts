'use client';

import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Session } from '@/lib/types';

export const SESSION_KEY = ['session'];

/** Changes who is signed in and drops everything cached for whoever was before. */
export const replaceSession = (
  queryClient: QueryClient,
  session: Session | null,
) => {
  // Not clear(): pages watching the session would never hear about the new one.
  queryClient.setQueryData(SESSION_KEY, session);
  queryClient.removeQueries({
    predicate: ({ queryKey }) => queryKey[0] !== SESSION_KEY[0],
  });
};

/** The signed-in user and their organization; null when signed out. */
export const useSession = () =>
  useQuery({
    queryKey: SESSION_KEY,
    queryFn: api.auth.session,
    staleTime: 5 * 60_000,
  });

/** Loads the user after a call that signed them in. */
export const useStartSession = () => {
  const queryClient = useQueryClient();
  return async () => {
    replaceSession(queryClient, await api.auth.me());
  };
};

export const useLogout = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.auth.logout,
    onSuccess: () => replaceSession(queryClient, null),
    onError: (error) =>
      toast.error('You’re still signed in', { description: error.message }),
  });
};
