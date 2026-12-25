'use client';

import { useQueries } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { setupSteps } from '@/lib/setup-steps';
import type { Mode } from '@/lib/types';

export const ORGANIZATION_KEY = ['organization'];
export const BILLING_KEY = ['billing'];
export const apiKeysKey = (mode: Mode) => ['api-keys', mode];

/** An owner's setup progress. Covers both modes at once, whichever one is showing. */
export const useSetup = () =>
  useQueries({
    queries: [
      { queryKey: ORGANIZATION_KEY, queryFn: api.organization.get },
      {
        queryKey: apiKeysKey('test'),
        queryFn: () => api.apiKeys.list('test'),
      },
      {
        queryKey: apiKeysKey('live'),
        queryFn: () => api.apiKeys.list('live'),
      },
      { queryKey: BILLING_KEY, queryFn: api.billing.get },
    ],
    combine: ([organization, testKeys, liveKeys, billing]) => {
      const queries = [organization, testKeys, liveKeys, billing];
      return {
        error: queries.find(({ error }) => error)?.error ?? null,
        retry: () =>
          queries
            .filter(({ isError }) => isError)
            .forEach(({ refetch }) => void refetch()),
        steps:
          organization.data && testKeys.data && liveKeys.data && billing.data
            ? setupSteps(
                organization.data,
                { test: testKeys.data, live: liveKeys.data },
                billing.data.subscription?.status ?? null,
              )
            : null,
      };
    },
  });
