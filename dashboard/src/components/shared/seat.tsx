import { cn } from '@/lib/utils';

/** A cinema seat. Marks progress across the dashboard: taken means done. */
export function Seat({
  taken,
  className,
}: {
  taken?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn(
        'size-6 shrink-0 transition-colors duration-500',
        taken ? 'text-tungsten' : 'text-input',
        className,
      )}
    >
      <path
        d="M7 15V8a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v7M7 15v-3a2 2 0 0 0-4 0v5a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-5a2 2 0 0 0-4 0v3Z"
        fill={taken ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}
