'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { replaceSession } from '@/hooks/use-session';
import { setAccessToken } from '@/lib/api-client';
import { resetMockData } from '@/mocks/server';

/** Says the data isn't real, and puts it back how it was. Only in the demo. */
export default function DemoNotice() {
  const queryClient = useQueryClient();

  return (
    <div className="grid gap-2 rounded-lg bg-secondary p-3 text-sm">
      <p>
        <strong>Demo.</strong> The data is made up, and your changes stay in
        this browser. Don’t enter real keys.
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          resetMockData();
          setAccessToken(null);
          replaceSession(queryClient, null);
        }}
      >
        Start over
      </Button>
    </div>
  );
}
