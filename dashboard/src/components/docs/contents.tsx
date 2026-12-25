'use client';

import { useEffect, useState } from 'react';
import { NativeSelect } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import { Method } from './parts';

export interface ContentsGroup {
  label: string;
  items: { id: string; label: string; method?: string }[];
}

/** The section being read: the last one whose top has passed under the header. */
const useCurrentSection = () => {
  const [current, setCurrent] = useState<string>();

  useEffect(() => {
    const sections = [...document.querySelectorAll('[data-doc]')];
    const update = () => {
      const passed = sections.filter(
        (section) => section.getBoundingClientRect().top <= 120,
      );
      const isAtEnd =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;
      setCurrent((isAtEnd ? sections : passed).at(-1)?.id ?? sections[0]?.id);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return current;
};

export function ContentsList({ groups }: { groups: ContentsGroup[] }) {
  const current = useCurrentSection();

  // Keeps the open section in view without moving the page.
  useEffect(() => {
    const link = document.querySelector<HTMLElement>(
      `[data-contents] a[href="#${current}"]`,
    );
    const list = link?.closest<HTMLElement>('[data-contents]');
    if (!link || !list) return;
    const { top, bottom } = link.getBoundingClientRect();
    const frame = list.getBoundingClientRect();
    if (top < frame.top) list.scrollTop -= frame.top - top + 16;
    if (bottom > frame.bottom) list.scrollTop += bottom - frame.bottom + 16;
  }, [current]);

  return (
    <nav
      aria-label="API docs"
      data-contents
      className="sticky top-16 hidden max-h-[calc(100dvh-4rem)] content-start gap-6 self-start overflow-y-auto py-10 pr-2 xl:grid"
    >
      {groups.map(({ label, items }) => (
        <div key={label}>
          <h2 className="px-3 pb-1 text-sm font-semibold text-muted-foreground">
            {label}
          </h2>
          <ul>
            {items.map(({ id, label, method }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={id === current ? 'location' : undefined}
                  className={cn(
                    'flex min-h-9 items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                    id === current && 'bg-secondary text-foreground',
                  )}
                >
                  <span className="min-w-0 flex-1">{label}</span>
                  {method && <Method className="text-xs">{method}</Method>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** The same list where there's no room beside the page. */
export function ContentsMenu({ groups }: { groups: ContentsGroup[] }) {
  const current = useCurrentSection();
  return (
    <div className="w-44 sm:w-64 xl:hidden">
      <NativeSelect
        aria-label="Go to"
        value={current ?? ''}
        onChange={({ target }) => {
          window.location.hash = target.value;
        }}
      >
        {groups.map(({ label, items }) => (
          <optgroup key={label} label={label}>
            {items.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </optgroup>
        ))}
      </NativeSelect>
    </div>
  );
}
