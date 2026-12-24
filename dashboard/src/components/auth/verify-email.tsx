'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { TextLink } from '@/components/shared/text-link';
import { SESSION_KEY } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { Screen, useAudience } from './screen';

export function VerifyEmail() {
  const token = useSearchParams().get('token');
  const queryClient = useQueryClient();
  // A query, not an effect: the link works once, and React may run an effect twice.
  const { isSuccess, error } = useQuery({
    queryKey: ['verify-email', token],
    queryFn: async () => {
      await api.auth.verifyEmail(token!);
      return true;
    },
    enabled: Boolean(token),
    staleTime: Infinity,
    retry: false,
  });
  useAudience(isSuccess ? 1 : 0.15);

  useEffect(() => {
    if (isSuccess)
      void queryClient.invalidateQueries({ queryKey: SESSION_KEY });
  }, [isSuccess, queryClient]);

  if (isSuccess) {
    return (
      <Screen
        title="You’re confirmed"
        footer={<TextLink href="/">Go to your dashboard</TextLink>}
      >
        <p role="status">Your email address is confirmed.</p>
      </Screen>
    );
  }
  if (error || !token) {
    return (
      <Screen
        title="That link didn’t work"
        footer={<TextLink href="/account">Send a new link</TextLink>}
      >
        <p role="alert">
          {error ? errorMessage(error) : 'This link is incomplete.'} Sign in to
          send yourself a new one.
        </p>
      </Screen>
    );
  }
  return (
    <Screen title="Confirming your email">
      <p role="status">One moment.</p>
    </Screen>
  );
}
