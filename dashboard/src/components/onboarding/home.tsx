'use client';

import { Link } from '@/components/shared/link';
import { SeatRow } from '@/components/shared/seat-row';
import { buttonVariants } from '@/components/ui/button';
import { useSession } from '@/hooks/use-session';
import { useSetup } from '@/hooks/use-setup';
import { canManage } from '@/lib/access';
import type { Membership } from '@/lib/types';
import { cn } from '@/lib/utils';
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
            ? `${organization.name} is open.`
            : `Get ${organization.name} ready to open.`}
        </h1>
        <div
          role="img"
          aria-label={`${all.filter(({ status }) => status === 'done').length} of ${all.length} setup steps done`}
          className="h-10"
        >
          <SeatRow
            seats={all.map(({ id, status }) => ({
              id,
              taken: status === 'done',
            }))}
            className="gap-2"
            seatClassName="size-10"
          />
        </div>
      </header>
      <SetupGuide organizationName={organization.name} />
    </div>
  );
}

function TeamHome({ organization }: { organization: Membership }) {
  const count = organization.locationIds.length;
  const isManager = canManage(organization);

  return (
    <header className="grid gap-4">
      <h1 className="unsqueeze type-heading text-4xl wrap-anywhere sm:text-6xl sm:font-extrabold xl:text-8xl">
        Welcome to {organization.name}.
      </h1>
      <p className="max-w-[60ch] text-lg text-muted-foreground">
        {count
          ? `You work at ${count} ${count === 1 ? 'location' : 'locations'}.`
          : 'You work across every location.'}{' '}
        {isManager
          ? 'Sell at the counter, or see how sales are going.'
          : 'Sell at the counter, or check tickets at the door.'}
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/box-office" className={cn(buttonVariants({ size: 'lg' }))}>
          Open the box office
        </Link>
        <Link
          href="/scan"
          className={cn(buttonVariants({ size: 'lg', variant: 'outline' }))}
        >
          Scan tickets
        </Link>
        {isManager && (
          <Link
            href="/reports"
            className={cn(buttonVariants({ size: 'lg', variant: 'outline' }))}
          >
            See reports
          </Link>
        )}
      </div>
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
