'use client';

import { useModeStore } from '@/lib/store';

/** For a page whose item isn't in the current mode. */
export function NotInMode({ what }: { what: string }) {
  const mode = useModeStore((state) => state.mode);

  return (
    <div className="grid gap-3">
      <h1 className="type-heading text-4xl">Not in {mode} mode</h1>
      <p className="max-w-[52ch] text-muted-foreground">
        Test and live {what} are kept apart, and this one isn’t here. Switch
        modes to look for it.
      </p>
    </div>
  );
}
