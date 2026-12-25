'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { type Lamp, lampFor } from '@/lib/settings';
import { useModeStore } from '@/lib/store';
import type { EmailFilters, Mode, Page, WebhookFilters } from '@/lib/types';
import { apiKeysKey, BILLING_KEY, ORGANIZATION_KEY } from './use-setup';

const SENDING_REFRESH_MS = 3000;

export const TEAM_KEY = ['team'];
export const MAIL_KEY = ['mail-config'];
export const paymentsKey = (mode: Mode) => ['payments', mode];
export const emailLogKey = (mode: Mode) => ['email-log', mode];
export const endpointsKey = (mode: Mode) => ['webhooks', mode];
export const deliveriesKey = (mode: Mode) => ['webhook-deliveries', mode];

const useCurrentMode = () => useModeStore(({ mode }) => mode);

export const useOrganization = () =>
  useQuery({ queryKey: ORGANIZATION_KEY, queryFn: api.organization.get });

export const useTeam = () =>
  useQuery({ queryKey: TEAM_KEY, queryFn: api.team.get });

/** Owners only. */
export const useBilling = (enabled = true, refreshMs?: number) =>
  useQuery({
    queryKey: BILLING_KEY,
    queryFn: api.billing.get,
    refetchInterval: refreshMs,
    enabled,
  });

export const usePaymentConfig = (refreshMs?: number, enabled = true) => {
  const mode = useCurrentMode();
  return useQuery({
    queryKey: paymentsKey(mode),
    queryFn: () => api.payments.get(mode),
    refetchInterval: refreshMs,
    enabled,
  });
};

export const useMailConfig = (enabled = true) =>
  useQuery({ queryKey: MAIL_KEY, queryFn: api.emails.get, enabled });

export const useApiKeys = (enabled = true) => {
  const mode = useCurrentMode();
  return useQuery({
    queryKey: apiKeysKey(mode),
    queryFn: () => api.apiKeys.list(mode),
    enabled,
  });
};

export const useWebhookEndpoints = (enabled = true) => {
  const mode = useCurrentMode();
  return useQuery({
    queryKey: endpointsKey(mode),
    queryFn: () => api.webhooks.endpoints(mode),
    enabled,
  });
};

/** A log in pages. The last list stays while another filter loads, but never across modes. */
const useLog = <T extends { status: string }>(
  mode: Mode,
  key: string[],
  filters: object,
  load: (page: number) => Promise<Page<T>>,
  unfinished: string,
) =>
  useInfiniteQuery({
    queryKey: [...key, filters],
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) =>
      meta.hasNextPage ? meta.page + 1 : undefined,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === mode ? previous : undefined,
    refetchInterval: ({ state }) =>
      state.data?.pages.some(({ data }) =>
        data.some(({ status }) => status === unfinished),
      ) && SENDING_REFRESH_MS,
  });

export const useEmailLog = (filters: EmailFilters) => {
  const mode = useCurrentMode();
  return useLog(
    mode,
    emailLogKey(mode),
    filters,
    (page) => api.emails.list(mode, filters, page),
    'queued',
  );
};

export const useWebhookDeliveries = (filters: WebhookFilters) => {
  const mode = useCurrentMode();
  return useLog(
    mode,
    deliveriesKey(mode),
    filters,
    (page) => api.webhooks.deliveries(mode, filters, page),
    'pending',
  );
};

/** What's connected in the current mode, by section. A section is missing until it's known. */
export const useLamps = (
  enabled: boolean,
): Record<string, Lamp | undefined> => {
  const payments = usePaymentConfig(undefined, enabled);
  const mail = useMailConfig(enabled);
  const keys = useApiKeys(enabled);
  const endpoints = useWebhookEndpoints(enabled);
  const lit = (isOn: boolean): Lamp => (isOn ? 'on' : 'off');

  return {
    payments: payments.isSuccess ? lampFor(payments.data) : undefined,
    email: mail.isSuccess ? lampFor(mail.data) : undefined,
    'api-keys': keys.data && lit(keys.data.some(({ revokedAt }) => !revokedAt)),
    webhooks:
      endpoints.data && lit(endpoints.data.some(({ enabled }) => enabled)),
  };
};
