'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { Wordmark } from '@/components/shared/wordmark';
import { cn } from '@/lib/utils';
import { Auditorium } from './auditorium';

const SeatedContext = createContext<(filled: number) => void>(() => {});

/** Seats this share of the audience (0 to 1) while the calling page is open. */
export const useAudience = (filled: number) => {
  const setFilled = useContext(SeatedContext);
  useEffect(() => setFilled(filled), [filled, setFilled]);
};

/** A dark auditorium that stays put while the signed-out pages change on its screen. */
export function ScreeningRoom({ children }: { children: React.ReactNode }) {
  const [filled, setFilled] = useState(0);

  return (
    <SeatedContext value={setFilled}>
      <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-[radial-gradient(90%_70%_at_50%_30%,#1b4a4f,#0d2b2f_55%,#081e21)]">
        <div className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-40 sm:px-8 sm:pt-[max(2.5rem,7vh)] sm:pb-64">
          <div
            data-mode="test"
            className="relative z-10 rounded-[4px] bg-[#f5f9f7] text-foreground shadow-[0_0_140px_20px_rgba(214,238,228,0.22),0_0_24px_rgba(214,238,228,0.35)]"
          >
            {children}
          </div>
        </div>
        <Auditorium
          filled={filled}
          className="absolute inset-x-0 bottom-0 -z-10 h-52 w-full sm:h-[min(25rem,44vh)]"
        />
      </main>
    </SeatedContext>
  );
}

interface ScreenProps {
  title: string;
  /** For short titles: a little smaller on wide screens, so they fit on one line. */
  oneLine?: boolean;
  children: React.ReactNode;
  description?: React.ReactNode;
  footer?: React.ReactNode;
}

/** What is showing: a title on the left, the form on the right. */
export function Screen({
  title,
  oneLine,
  description,
  footer,
  children,
}: ScreenProps) {
  return (
    <div className="grid gap-8 p-6 sm:p-10 md:grid-cols-[1.1fr_1fr] md:gap-14">
      <div className="flex flex-col gap-4">
        <Wordmark className="mb-4 text-3xl md:mb-auto md:pb-10" />
        <h1
          key={title}
          className={cn(
            'unsqueeze type-heading text-4xl sm:text-5xl',
            oneLine ? 'lg:text-[3.25rem] lg:whitespace-nowrap' : 'lg:text-6xl',
          )}
        >
          {title}
        </h1>
        {description && (
          <p className="max-w-[38ch] text-muted-foreground">{description}</p>
        )}
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-6">
        {children}
        {footer && <p className="text-sm text-muted-foreground">{footer}</p>}
      </div>
    </div>
  );
}
