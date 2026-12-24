import { cn } from '@/lib/utils';

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('type-heading text-xl tracking-tight', className)}>
      Nimbus
    </span>
  );
}
