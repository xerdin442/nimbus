import type { Lamp } from '@/lib/settings';
import { cn } from '@/lib/utils';

const LIGHTS: Record<Lamp, string> = {
  on: 'lamp-on bg-tungsten shadow-[0_0_8px_var(--tungsten)]',
  attention: 'lamp-on bg-velvet',
  off: 'border border-input',
};

/** A pilot light. It flickers once as it comes on. */
export function LampLight({
  lamp,
  className,
}: {
  lamp: Lamp;
  className?: string;
}) {
  return (
    <span
      key={lamp}
      aria-hidden
      className={cn('size-2 shrink-0 rounded-full', LIGHTS[lamp], className)}
    />
  );
}
