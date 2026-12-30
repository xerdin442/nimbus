import { LogOut, UserRound } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Wordmark } from '@/components/shared/wordmark';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLeavePlatform, usePlatformPayments } from '@/hooks/use-platform';
import type { PlatformSession } from '@/lib/types';

// The condition is spelled out so a normal build leaves the demo out entirely.
const DemoPlatform =
  process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? dynamic(() => import('./demo-platform').then((demo) => demo.DemoNote))
    : null;

const clock = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
});

function AdminMenu({
  session: { email, isSuperAdmin, sessionExpiresAt },
}: {
  session: PlatformSession;
}) {
  const leave = useLeavePlatform();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" className="max-w-64 min-w-0 shrink" />}
      >
        <UserRound aria-hidden />
        <span className="truncate max-md:sr-only">{email}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="px-2.5 py-2 text-sm">
          <p className="truncate font-semibold">{email}</p>
          <p>{isSuperAdmin ? 'Super admin' : 'Admin'}</p>
          <p className="text-muted-foreground">
            Signed in until {clock.format(new Date(sessionExpiresAt))}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={leave.isPending}
          onClick={() => leave.mutate()}
        >
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const PAGES = [
  { href: '/platform', label: 'Plans' },
  { href: '/platform/cinemas', label: 'Cinemas' },
  { href: '/platform/payments', label: 'Payments' },
  { href: '/platform/admins', label: 'Admins' },
];

/** How many payments are waiting for someone. */
function PaymentCount() {
  const { data } = usePlatformPayments();
  const total = data?.pages[0].meta.total;
  if (!total) return null;
  return (
    <span className="ml-1.5 rounded-full bg-tungsten px-1.5 text-xs leading-5 text-primary-foreground tabular-nums">
      {total}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

function PlatformNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Platform"
      className="max-md:order-last max-md:w-full max-md:pb-2 md:shrink-0 md:grow md:pl-4"
    >
      <ul className="flex gap-1">
        {PAGES.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={
                href === pathname
                  ? 'page'
                  : href !== '/platform' && pathname.startsWith(`${href}/`)
                    ? 'true'
                    : undefined
              }
              className="flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current]:bg-secondary aria-[current]:text-foreground"
            >
              {label}
              {href === '/platform/payments' && <PaymentCount />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function PlatformFrame({
  session,
  children,
}: {
  session: PlatformSession;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 sm:px-8 md:flex-nowrap">
          <span className="flex h-16 items-center gap-2.5">
            <Wordmark />
            <span className="font-semibold">Platform</span>
          </span>
          <PlatformNav />
          <AdminMenu session={session} />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-8 pb-16 sm:px-8 sm:pt-12">
        {children}
        {DemoPlatform && <DemoPlatform />}
      </main>
    </>
  );
}
