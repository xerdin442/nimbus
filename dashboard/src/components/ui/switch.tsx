'use client';

import { Switch as SwitchPrimitive } from '@base-ui/react/switch';
import { cn } from '@/lib/utils';

/** Drawn like the mode switch: a lamp that slides on. */
export function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'relative h-6 w-11 shrink-0 cursor-pointer rounded-full border border-input transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-foreground data-checked:bg-foreground data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="absolute top-1/2 left-1 size-4 -translate-y-1/2 rounded-full bg-input transition-transform duration-300 data-checked:translate-x-[1.125rem] data-checked:bg-tungsten data-checked:shadow-[0_0_10px_var(--tungsten)]" />
    </SwitchPrimitive.Root>
  );
}
