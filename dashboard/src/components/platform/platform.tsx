'use client';

import { ScreeningRoom } from '@/components/auth/screen';
import { FullPageNotice } from '@/components/shared/notice';
import { Wordmark } from '@/components/shared/wordmark';
import { usePlatformSession } from '@/hooks/use-platform';
import { Admins } from './admins';
import { PlatformFrame } from './platform-frame';
import { PlatformSignIn } from './platform-sign-in';

/** Where the people who run Nimbus sign in and work. Nothing on a cinema's pages links here. */
export function Platform() {
  const { data: session, error, refetch } = usePlatformSession();

  if (session) {
    return (
      <PlatformFrame session={session}>
        <Admins session={session} />
      </PlatformFrame>
    );
  }
  if (session === null) {
    return (
      <ScreeningRoom>
        <PlatformSignIn />
      </ScreeningRoom>
    );
  }
  if (error) {
    return (
      <FullPageNotice
        title="Nimbus isn’t answering"
        action={{ label: 'Try again', onClick: () => void refetch() }}
      >
        {error.message}
      </FullPageNotice>
    );
  }
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center">
      <Wordmark className="text-4xl" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
