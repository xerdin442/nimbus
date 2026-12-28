import type { InfiniteData } from '@tanstack/react-query';
import { LoadError } from '@/components/shared/load-error';
import { LoadingButton } from '@/components/shared/loading-button';
import { Skeleton } from '@/components/ui/skeleton';
import type { Page } from '@/lib/types';
import { cn } from '@/lib/utils';

/** A long list, newest first, that loads more when asked. */
export function Log<T>({
  list,
  what,
  one,
  many,
  empty,
  children,
}: {
  list: {
    data: InfiniteData<Page<T>> | undefined;
    error: Error | null;
    refetch: () => unknown;
    isPlaceholderData: boolean;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    fetchNextPage: () => unknown;
  };
  /** "The deliveries" */
  what: string;
  one: string;
  many: string;
  empty: string;
  children: (item: T, index: number) => React.ReactNode;
}) {
  if (!list.data) {
    return list.error ? (
      <LoadError
        what={what}
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    ) : (
      <Skeleton className="h-64" />
    );
  }
  const { total } = list.data.pages[0].meta;
  if (!total) {
    return (
      <p role="status" className="text-muted-foreground">
        {empty}
      </p>
    );
  }

  return (
    <div
      aria-busy={list.isPlaceholderData}
      className={cn(
        'grid grid-cols-[minmax(0,1fr)] gap-3 transition-opacity',
        list.isPlaceholderData && 'opacity-50',
      )}
    >
      <p role="status" className="text-sm text-muted-foreground tabular-nums">
        {total.toLocaleString('en')} {total === 1 ? one : many}, newest first
      </p>
      <ul className="divide-y border-y">
        {list.data.pages.flatMap(({ data }) => data).map(children)}
      </ul>
      {list.hasNextPage && (
        <LoadingButton
          variant="outline"
          className="mt-2 justify-self-center"
          loading={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          Show more
        </LoadingButton>
      )}
    </div>
  );
}
