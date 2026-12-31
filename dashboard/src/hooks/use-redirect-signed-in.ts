'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useRouter } from '@/hooks/use-navigation';
import { safeNextPath } from '@/lib/next-path';
import { useSession } from './use-session';

/** Sends people who are signed in, or just became so, to where they were heading. */
export const useRedirectSignedIn = () => {
  const { data: session } = useSession();
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get('next'));

  useEffect(() => {
    if (session) router.replace(next);
  }, [session, router, next]);
};
