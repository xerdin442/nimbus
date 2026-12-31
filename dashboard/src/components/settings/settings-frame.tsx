'use client';

import { useEffect, useRef } from 'react';
import { Link } from '@/components/shared/link';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { usePathname, useRouter } from '@/hooks/use-navigation';
import { useSession } from '@/hooks/use-session';
import { useLamps } from '@/hooks/use-settings';
import { LAMP_LABELS, SECTIONS, sectionsFor } from '@/lib/settings';
import type { Role } from '@/lib/types';
import { cn } from '@/lib/utils';
import { LampLight } from './lamp';

function SectionNav({ role, current }: { role: Role; current?: string }) {
  const lamps = useLamps(role === 'owner');
  const currentLink = useRef<HTMLAnchorElement>(null);

  // On a phone the row scrolls, and the open section may start out of sight.
  useEffect(() => {
    currentLink.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [current]);

  return (
    <nav
      aria-label="Settings"
      className="relative -mx-4 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0 xl:sticky xl:top-6"
    >
      <ul className="flex w-max gap-1 sm:w-auto sm:flex-wrap xl:grid">
        {sectionsFor(role).map(({ id, label, icon: Icon }) => {
          const lamp = lamps[id];
          return (
            <li key={id}>
              <Link
                ref={id === current ? currentLink : undefined}
                href={`/settings/${id}`}
                aria-current={id === current ? 'page' : undefined}
                className="flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current]:bg-secondary aria-[current]:text-foreground"
              >
                <Icon aria-hidden className="size-4 max-xl:hidden" />
                {label}
                {lamp && (
                  <Tooltip>
                    <TooltipTrigger
                      render={<span className="-m-2 flex p-2 xl:ml-auto" />}
                    >
                      <LampLight lamp={lamp} />
                      <span className="sr-only">({LAMP_LABELS[lamp]})</span>
                    </TooltipTrigger>
                    <TooltipContent className="first-letter:uppercase">
                      {LAMP_LABELS[lamp]}
                    </TooltipContent>
                  </Tooltip>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function OffLimits({ children }: { children: React.ReactNode }) {
  return (
    <p className="max-w-[52ch] text-lg text-muted-foreground">{children}</p>
  );
}

export function SettingsFrame({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const [, , current] = usePathname().split('/');
  if (!session?.organization) return null;

  const { role } = session.organization;
  const allowed = sectionsFor(role);
  if (!allowed.length) {
    return <OffLimits>Settings are for owners and managers.</OffLimits>;
  }
  const section = SECTIONS.find(({ id }) => id === current);
  const isAllowed = !section || allowed.includes(section);

  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,1fr)] items-start gap-8',
        'xl:grid-cols-[11rem_minmax(0,1fr)] xl:gap-14',
      )}
    >
      <SectionNav role={role} current={current} />
      {isAllowed ? (
        children
      ) : (
        <OffLimits>Only an owner can change this.</OffLimits>
      )}
    </div>
  );
}

/** Opens the first section someone can use. */
export function FirstSection() {
  const { data: session } = useSession();
  const router = useRouter();
  const first =
    session?.organization && sectionsFor(session.organization.role)[0];

  useEffect(() => {
    if (first) router.replace(`/settings/${first.id}`);
  }, [first, router]);
  return null;
}
