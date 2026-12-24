'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { FullPageNotice } from '@/components/shared/notice';
import { Wordmark } from '@/components/shared/wordmark';
import { useModeLighting } from '@/hooks/use-mode';
import { useLogout, useSession } from '@/hooks/use-session';
import type { Membership, User } from '@/lib/types';
import { TestBanner } from './mode-switch';
import { SidebarContent } from './sidebar';
import { TopBar } from './top-bar';

function Frame({
  user,
  organization,
  children,
}: {
  user: User;
  organization: Membership;
  children: React.ReactNode;
}) {
  useModeLighting();

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-primary p-3 text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <TestBanner />
      <div className="flex flex-1">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 bg-card lg:block">
          <SidebarContent organization={organization} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar user={user} organization={organization} />
          <main
            id="content"
            tabIndex={-1}
            className="w-full max-w-6xl flex-1 px-4 pt-4 pb-16 outline-none sm:px-8"
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

/** Everything behind sign-in: checks the session, then frames the page. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: session, error, refetch } = useSession();
  const logout = useLogout();
  const router = useRouter();
  const pathname = usePathname();
  const isSignedOut = session === null;

  useEffect(() => {
    if (isSignedOut) {
      router.replace(
        pathname === '/'
          ? '/login'
          : `/login?next=${encodeURIComponent(pathname)}`,
      );
    }
  }, [isSignedOut, pathname, router]);

  if (session?.organization) {
    return (
      <Frame user={session.user} organization={session.organization}>
        {children}
      </Frame>
    );
  }
  if (session) {
    return (
      <FullPageNotice
        title="You’re not on a team"
        action={{ label: 'Sign out', onClick: () => logout.mutate() }}
      >
        {session.user.email} no longer belongs to a cinema on Nimbus. Ask an
        owner to invite you again.
      </FullPageNotice>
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
    <div
      role="status"
      className="flex min-h-dvh items-center justify-center text-foreground"
    >
      <Wordmark className="animate-pulse text-4xl" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
