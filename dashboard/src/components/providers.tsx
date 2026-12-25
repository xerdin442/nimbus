'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { replaceSession } from '@/hooks/use-session';
import { ApiError, handleSignedOut } from '@/lib/api-client';

/** Only failures that may pass on their own: no connection, or the API erroring. */
const isTransient = (error: Error) =>
  !(error instanceof ApiError) || error.status === 0 || error.status >= 500;

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: (failures, error) => failures < 1 && isTransient(error),
          },
          mutations: { retry: 0 },
        },
      }),
  );

  useEffect(() => {
    handleSignedOut(() => replaceSession(queryClient, null));
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{children}</TooltipProvider>
      <Toaster
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast:
              '!rounded-lg !border-border !bg-popover !text-popover-foreground !font-sans',
            description: '!text-muted-foreground',
          },
        }}
      />
    </QueryClientProvider>
  );
}
