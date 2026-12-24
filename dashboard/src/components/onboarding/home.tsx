'use client';

import { Seat } from '@/components/shared/seat';
import { useSession } from '@/hooks/use-session';
import { useSetup } from '@/hooks/use-setup';
import type { Membership } from '@/lib/types';
import { ConfirmEmailNotice } from './confirm-email-notice';
import { SetupGuide } from './setup-guide';

function OwnerHome({ organization }: { organization: Membership }) {
  const { steps } = useSetup();
  const all = steps ? [...steps.test, ...steps.live] : [];
  const isReady = steps && all.every(({ status }) => status === 'done');

  return (
    <div className="grid gap-12">
      <header className="grid gap-6">
        <h1 className="unsqueeze type-heading text-4xl wrap-anywhere sm:text-6xl sm:font-extrabold xl:text-8xl">
          {isReady
            ? `${organization.name} is open`
            : `Get ${organization.name} ready to open`}
        </h1>
        <div
          role="img"
          aria-label={`${all.filter(({ status }) => status === 'done').length} of ${all.length} setup steps done`}
          className="-ml-1 flex h-10 gap-2"
        >
          {all.map(({ id, status }) => (
            <Seat key={id} taken={status === 'done'} className="size-10" />
          ))}
        </div>
      </header>
      <SetupGuide organizationName={organization.name} />
    </div>
  );
}

function TeamHome({ organization }: { organization: Membership }) {
  const count = organization.locationIds.length;

  return (
    <header className="grid gap-4">
      <h1 className="unsqueeze type-heading text-4xl wrap-anywhere sm:text-6xl sm:font-extrabold xl:text-8xl">
        Welcome to {organization.name}
      </h1>
      <p className="max-w-[60ch] text-lg text-muted-foreground">
        {count
          ? `You work at ${count} ${count === 1 ? 'location' : 'locations'}.`
          : 'You work across every location.'}{' '}
        {organization.role === 'manager'
          ? 'Showtimes, reservations and reports will open from the menu as they’re added.'
          : 'The box office and ticket scanner will open from the menu as they’re added.'}
      </p>
    </header>
  );
}

export function Home() {
  const { data: session } = useSession();
  if (!session?.organization) return null;

  return (
    <div className="grid gap-10">
      {!session.user.emailVerifiedAt && (
        <ConfirmEmailNotice email={session.user.email} />
      )}
      {session.organization.role === 'owner' ? (
        <OwnerHome organization={session.organization} />
      ) : (
        <TeamHome organization={session.organization} />
      )}
    </div>
  );
}
