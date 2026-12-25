import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';

/** For when there is nothing to show: what happened, and the way on. */
export function Notice({
  title,
  children,
  href = '/',
  action = 'See what’s showing',
  onRetry,
}: {
  title: string;
  children?: React.ReactNode;
  href?: string;
  action?: string;
  /** Offers another go instead of a way on. */
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-5 py-16">
      <h1 className="type-heading text-4xl sm:text-5xl">{title}</h1>
      {children && <p className="max-w-prose text-lg">{children}</p>}
      {onRetry ? (
        <Button size="lg" onClick={onRetry}>
          Try again
        </Button>
      ) : (
        <Link href={href} className={buttonVariants({ size: 'lg' })}>
          {action}
        </Link>
      )}
    </div>
  );
}
