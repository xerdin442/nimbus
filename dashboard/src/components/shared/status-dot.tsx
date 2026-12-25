import { cn } from '@/lib/utils';

export type Tone = 'good' | 'waiting' | 'bad' | 'over';

const DOTS: Record<Tone, string> = {
  good: 'bg-(--seat)',
  waiting: 'bg-tungsten',
  bad: 'bg-velvet',
  over: 'border border-current',
};

export function StatusDot({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap">
      <span
        aria-hidden
        className={cn('size-2 shrink-0 rounded-full', DOTS[tone])}
      />
      {label}
    </span>
  );
}
