'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { ConfirmEmailNotice } from '@/components/onboarding/confirm-email-notice';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { deviceName } from '@/lib/device';
import { roleLabel } from '@/lib/nav';
import type { DeviceSession } from '@/lib/types';

const DEVICES_KEY = ['devices'];

function Device({ device }: { device: DeviceSession }) {
  const queryClient = useQueryClient();
  const name = deviceName(device.userAgent);
  const signOut = useMutation({
    mutationFn: () => api.auth.signOutDevice(device.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: DEVICES_KEY });
      toast.success(`${name} signed out`);
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <li className="flex items-center gap-4 py-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{name}</p>
        <p className="text-sm text-muted-foreground">
          {device.current
            ? 'This device'
            : `Last used ${formatDistanceToNow(new Date(device.lastUsedAt), { addSuffix: true })}`}
          {device.ipAddress && `, from ${device.ipAddress}`}
        </p>
      </div>
      {!device.current && (
        <LoadingButton
          variant="outline"
          size="sm"
          loading={signOut.isPending}
          onClick={() => signOut.mutate()}
          aria-label={`Sign out ${name}`}
        >
          Sign out
        </LoadingButton>
      )}
    </li>
  );
}

export function Account() {
  const { data: session } = useSession();
  const devices = useQuery({
    queryKey: DEVICES_KEY,
    queryFn: api.auth.devices,
  });
  if (!session?.organization) return null;
  const { user, organization } = session;

  return (
    <div className="grid max-w-2xl gap-12">
      <h1 className="unsqueeze type-heading text-4xl sm:text-5xl">
        Your account
      </h1>
      {!user.emailVerifiedAt && <ConfirmEmailNotice email={user.email} />}
      <dl className="grid gap-4">
        {[
          ['Name', user.name],
          ['Email', user.email],
          [
            'Role',
            `${roleLabel(organization.role, organization.locationIds)} at ${organization.name}`,
          ],
        ].map(([label, value]) => (
          <div key={label} className="grid gap-x-8 sm:grid-cols-[8rem_1fr]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="border-b border-input pb-3 text-xl font-semibold">
          Where you’re signed in
        </h2>
        {devices.data ? (
          <ul className="divide-y">
            {devices.data.map((device) => (
              <Device key={device.id} device={device} />
            ))}
          </ul>
        ) : devices.error ? (
          <div role="alert" className="grid justify-items-start gap-3 py-4">
            <p>Your devices didn’t load. {devices.error.message}</p>
            <Button variant="outline" onClick={() => void devices.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <Skeleton className="mt-4 h-16" />
        )}
      </section>
    </div>
  );
}
