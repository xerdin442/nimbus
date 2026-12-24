'use client';

import { useMode } from '@/hooks/use-mode';
import { cn } from '@/lib/utils';

/** Every page with separate test and live data follows this. */
export function ModeSwitch() {
  const { mode, switchMode } = useMode();
  const isTest = mode === 'test';

  return (
    <button
      type="button"
      onClick={() => switchMode(isTest ? 'live' : 'test')}
      className="flex h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm font-semibold outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {isTest ? 'Test mode' : 'Live mode'}
      <span className="sr-only">
        , switch to {isTest ? 'live mode' : 'test mode'}
      </span>
      <span
        aria-hidden
        className={cn(
          'relative h-6 w-11 rounded-full border transition-colors',
          isTest ? 'border-foreground bg-foreground' : 'border-input',
        )}
      >
        {/* A lamp: lit in test mode. */}
        <span
          className={cn(
            'absolute top-1/2 left-1 size-4 -translate-y-1/2 rounded-full transition-transform duration-300',
            isTest
              ? 'translate-x-[1.125rem] bg-tungsten shadow-[0_0_10px_var(--tungsten)]'
              : 'bg-input',
          )}
        />
      </span>
    </button>
  );
}

/** Clapperboard tape across the top, so test data is never mistaken for real sales. */
export function TestBanner() {
  const { mode } = useMode();
  if (mode !== 'test') return null;

  return (
    <div role="status">
      <div aria-hidden className="clapper h-2.5" />
      <p className="bg-[#0d2b2f] px-4 py-1.5 text-center text-sm text-[#f5f9f7]">
        You’re in test mode. No real money moves here.
      </p>
    </div>
  );
}
