'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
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

/** Clipped, not wrapped, as the sidebar narrows. */
const LABEL =
  'min-w-0 flex-1 overflow-hidden whitespace-nowrap transition-opacity duration-200';

function NavRow({
  item: { label, href, icon: Icon, motion, soon },
  isCollapsed,
  onNavigate,
}: {
  item: NavItem;
  isCollapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const isCurrent = href === '/' ? pathname === '/' : pathname.startsWith(href);

  if (soon) {
    return (
      <span
        title={isCollapsed ? `${label}, coming soon` : undefined}
        className={cn(ROW, 'text-muted-foreground')}
      >
        <Icon
          aria-hidden
          data-motion={motion}
          className="size-4 shrink-0 opacity-70"
        />
        <span
          className={cn(
            LABEL,
            'flex items-center justify-between',
            isCollapsed && 'opacity-0',
          )}
        >
          {label}
          <span className="text-xs">Soon</span>
        </span>
      </span>
    );
  }
  return (
    <Link
      href={href}
      onClick={onNavigate}
      title={isCollapsed ? label : undefined}
      aria-current={isCurrent ? 'page' : undefined}
      className={cn(
        ROW,
        'font-semibold outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50',
        isCurrent && 'bg-secondary',
      )}
    >
      <Icon aria-hidden data-motion={motion} className="size-4 shrink-0" />
      <span className={cn(LABEL, isCollapsed && 'opacity-0')}>{label}</span>
    </Link>
  );
}

export function SidebarContent({
  organization,
  isCollapsed = false,
  onToggle,
  onNavigate,
}: {
  organization: Membership;
  /** Down to its icons, which stay where they were. */
  isCollapsed?: boolean;
  /** Left out where the sidebar can't collapse. */
  onToggle?: () => void;
  onNavigate?: () => void;
}) {
  return (
    <div
      className={cn(
        'flex h-full flex-col gap-6 overflow-x-hidden overflow-y-auto p-4',
        isCollapsed && '[scrollbar-width:none]',
      )}
    >
      <div className="flex items-start">
        <div
          className={cn(
            'min-w-0 flex-1 overflow-hidden pt-1 whitespace-nowrap transition-opacity duration-200',
            isCollapsed ? 'opacity-0' : 'pl-3',
          )}
        >
          <Wordmark />
          <p className="mt-1 truncate text-sm text-muted-foreground">
            {organization.name}
          </p>
        </div>
        {onToggle && (
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isCollapsed}
            aria-controls="sidebar"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="-mt-1 shrink-0"
            onClick={onToggle}
          >
            {isCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        )}
      </div>
      <nav aria-label="Main" className="flex flex-col gap-5">
        {navFor(organization.role).map(({ label, items }) => (
          <div key={label ?? 'home'}>
            {label && (
              <h2
                className={cn(
                  'overflow-hidden px-3 pb-1 text-sm font-semibold whitespace-nowrap text-muted-foreground transition-opacity duration-200',
                  isCollapsed && 'opacity-0',
                )}
              >
                {label}
              </h2>
            )}
            <ul>
              {items.map((item) => (
                <li key={item.href}>
                  <NavRow
                    item={item}
                    isCollapsed={isCollapsed}
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {DemoNotice && !isCollapsed && (
        <div className="min-w-52">
          <DemoNotice />
        </div>
      )}
    </div>
  );
}
