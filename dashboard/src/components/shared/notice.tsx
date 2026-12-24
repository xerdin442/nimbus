import { Button } from '@/components/ui/button';

/** A full-page message for when there is nothing else to show. */
export function FullPageNotice({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 p-6">
      <h1 className="type-heading text-4xl">{title}</h1>
      <div className="text-muted-foreground">{children}</div>
      {action && <Button onClick={action.onClick}>{action.label}</Button>}
    </main>
  );
}
