'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { TIER_NAMES } from '@/lib/billing';
import type { Checkout } from '@/lib/types';
import { useBilling } from './use-settings';
import { ORGANIZATION_KEY } from './use-setup';

const CHECK_EVERY_MS = 2000;
const GIVE_UP_MS = 60_000;
/** The plan being paid for, kept while Paystack's page is open. */
const PAYING_FOR_KEY = 'nimbus-paying-for';

/** Leaves for Paystack to pay for a plan. It stays pending until the page changes. */
export const useCheckout = (planId: string, start: () => Promise<Checkout>) =>
  useMutation({
    mutationFn: start,
    onSuccess: ({ authorizationUrl }) => {
      sessionStorage.setItem(PAYING_FOR_KEY, planId);
      window.location.assign(authorizationUrl);
    },
  });

/** After Paystack sends someone back: `waiting` until its message arrives, then `late` if it doesn't. */
export const useCheckoutReturn = (): 'waiting' | 'late' | null => {
  const queryClient = useQueryClient();
  const isBack = useSearchParams().has('reference');
  const [isLate, setLate] = useState(false);
  const { data } = useBilling(true, isBack ? CHECK_EVERY_MS : undefined);
  const subscription = data?.subscription;

  useEffect(() => {
    if (!isBack) return;
    const timer = setTimeout(() => setLate(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [isBack]);

  useEffect(() => {
    if (!isBack || subscription?.status !== 'active') return;
    const planId = sessionStorage.getItem(PAYING_FOR_KEY);
    if (planId && planId !== subscription.plan.id) return;
    sessionStorage.removeItem(PAYING_FOR_KEY);
    window.history.replaceState(null, '', '?');
    toast.success(`You’re on ${TIER_NAMES[subscription.plan.tier]}`);
    void queryClient.invalidateQueries({ queryKey: ORGANIZATION_KEY });
  }, [isBack, subscription, queryClient]);

  return isBack ? (isLate ? 'late' : 'waiting') : null;
};
