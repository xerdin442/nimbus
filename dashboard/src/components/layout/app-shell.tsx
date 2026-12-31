'use client';

import { useEffect } from 'react';
import { BillingBanner } from '@/components/billing/billing-notice';
import { FullPageNotice } from '@/components/shared/notice';
import { Wordmark } from '@/components/shared/wordmark';
import { useModeLighting } from '@/hooks/use-mode';
import { usePathname, useRouter } from '@/hooks/use-navigation';
import { useLogout, useSession } from '@/hooks/use-session';
import { useSidebarStore } from '@/lib/store';
import type { Membership, User } from '@/lib/types';
import { cn } from '@/lib/utils';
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
  const { isCollapsed, toggle } = useSidebarStore();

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
        <aside
          id="sidebar"
          className={cn(
            'sticky top-0 hidden h-dvh shrink-0 bg-card transition-[width] duration-300 ease-out lg:block',
            isCollapsed ? 'w-18' : 'w-60',
          )}
        >
          <SidebarContent
            organization={organization}
            isCollapsed={isCollapsed}
            onToggle={toggle}
          />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar user={user} organization={organization} />
          <main
            id="content"
            tabIndex={-1}
            className={cn(
              'w-full flex-1 px-4 pt-4 pb-16 transition-[max-width] duration-300 ease-out outline-none sm:px-8',
              isCollapsed ? 'max-w-6xl lg:max-w-7xl' : 'max-w-6xl',
            )}
          >
            {organization.role === 'owner' && <BillingBanner />}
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
