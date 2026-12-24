import { Button } from '@/components/ui/button';

/** Stands in for something that didn't load. */
export function LoadError({
  what,
  error,
  onRetry,
}: {
  /** "Your locations" */
  what: string;
  error: Error;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="grid justify-items-start gap-3">
      <p>
        {what} didn’t load. {error.message}
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
