import { LoadError } from '@/components/shared/load-error';
import { Skeleton } from '@/components/ui/skeleton';

/** One page of settings. */
export function SettingsPage({
  title,
  intro,
  action,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <header className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">
            {title}
          </h1>
          {action}
        </div>
        {intro && <p className="max-w-[60ch] text-muted-foreground">{intro}</p>}
      </header>
      {children}
    </div>
  );
}

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  /** Sits opposite the heading. */
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-input pb-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Stands in while a query loads or after it fails. */
export function Loaded<T>({
  query,
  what,
  children,
}: {
  query: { data: T | undefined; error: Error | null; refetch: () => unknown };
  /** "Your team" */
  what: string;
  children: (data: T) => React.ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) {
    return (
      <LoadError
        what={what}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <Skeleton className="h-40" />;
}

/** Labelled facts, one to a line. */
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-3">
      {items.map(([label, value]) => (
        <div key={label} className="grid gap-x-8 sm:grid-cols-[9rem_1fr]">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
