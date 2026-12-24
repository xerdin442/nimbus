'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Wordmark } from '@/components/shared/wordmark';
import { navFor, type NavItem } from '@/lib/nav';
import type { Membership } from '@/lib/types';
import { cn } from '@/lib/utils';

// The condition is spelled out so a normal build leaves the demo out entirely.
const DemoNotice =
  process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? dynamic(() => import('./demo-notice'))
    : null;

const ROW = 'nav-row flex h-9 items-center gap-3 rounded-md px-3 text-sm';

function NavRow({
  item: { label, href, icon: Icon, motion, soon },
  onNavigate,
}: {
  item: NavItem;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const isCurrent = href === '/' ? pathname === '/' : pathname.startsWith(href);

  if (soon) {
    return (
      <span className={cn(ROW, 'text-muted-foreground')}>
        <Icon aria-hidden data-motion={motion} className="size-4 opacity-70" />
        {label}
        <span className="ml-auto text-xs">Soon</span>
      </span>
    );
  }
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={isCurrent ? 'page' : undefined}
      className={cn(
        ROW,
        'font-semibold outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50',
        isCurrent && 'bg-secondary',
      )}
    >
      <Icon aria-hidden data-motion={motion} className="size-4" />
      {label}
    </Link>
  );
}

export function SidebarContent({
  organization,
  onNavigate,
}: {
  organization: Membership;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto p-4">
      <div className="px-3 pt-1">
        <Wordmark />
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {organization.name}
        </p>
      </div>
      <nav aria-label="Main" className="flex flex-col gap-5">
        {navFor(organization.role).map(({ label, items }) => (
          <div key={label ?? 'home'}>
            {label && (
              <h2 className="px-3 pb-1 text-sm font-semibold text-muted-foreground">
                {label}
              </h2>
            )}
            <ul>
              {items.map((item) => (
                <li key={item.href}>
                  <NavRow item={item} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {DemoNotice && <DemoNotice />}
    </div>
  );
}
