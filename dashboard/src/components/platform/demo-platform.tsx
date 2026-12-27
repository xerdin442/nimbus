'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { request } from '@/lib/api-client';
import { DEMO_ADMINS } from '@/mocks/platform';

/** One-click ways in. Only in the demo, like everything here. */
export function DemoAdmins({ onPick }: { onPick: (email: string) => void }) {
  return (
    <div className="grid gap-3 rounded-lg bg-secondary p-4">
      <p className="text-sm">
        <strong>This is a demo.</strong> See how Nimbus itself is run, as:
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onPick(DEMO_ADMINS.superAdmin)}>
          Super admin
        </Button>
        <Button variant="outline" onClick={() => onPick(DEMO_ADMINS.admin)}>
          Admin
        </Button>
      </div>
    </div>
  );
}

/** Stands in for the email. */
export function DemoCode({
  email,
  codesSent,
}: {
  email: string;
  codesSent: number;
}) {
  const { data } = useQuery({
    queryKey: ['demo-platform-code', email, codesSent],
    queryFn: () =>
      request<{ code: string | null }>(
        `/demo/platform/code?email=${encodeURIComponent(email)}`,
        { auth: false },
      ),
    staleTime: 0,
  });

  return (
    <p className="min-h-13 rounded-lg bg-secondary p-4 text-sm">
      {data?.code && (
        <>
          <strong>The demo sends no email.</strong> Your code is{' '}
          <strong className="text-base tabular-nums">{data.code}</strong>
        </>
      )}
      {data && !data.code && (
        <>
          <strong>No code was sent.</strong> This email has no access, and the
          real page doesn’t say so.
        </>
      )}
    </p>
  );
}

export function DemoNote() {
  const queryClient = useQueryClient();

  return (
    <div className="mt-12 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary p-4 text-sm">
      <p>
        <strong>Demo.</strong> These people are made up, and your changes stay
        in this browser.
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={async () => {
          await request('/demo/platform/reset', {
            method: 'POST',
            auth: false,
          });
          await queryClient.resetQueries({ queryKey: ['platform'] });
        }}
      >
        Start over
      </Button>
    </div>
  );
}
