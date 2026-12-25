'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConnectEmailDialog } from '@/components/onboarding/connect-email-dialog';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useSession } from '@/hooks/use-session';
import {
  useBilling,
  useMailConfig,
  useOrganization,
} from '@/hooks/use-settings';
import {
  ORGANIZATION_SETTINGS_KEY,
  useOrganizationSettings,
} from '@/hooks/use-showtimes';
import { api } from '@/lib/api';
import { PROVIDER_NAMES } from '@/lib/emails';
import { errorMessage } from '@/lib/errors';
import { formatDay } from '@/lib/schedule';
import { useModeStore } from '@/lib/store';
import type { MailConfig, OrganizationSettings } from '@/lib/types';
import { Branding } from './branding';
import { Facts, Loaded, Section, SettingsPage } from './section';

function Sender({
  config,
  organizationName,
}: {
  config: MailConfig | null;
  organizationName: string;
}) {
  const [open, setOpen] = useState(false);
  const isBroken = config?.status === 'broken';

  return (
    <Section title="Sender">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="grid min-w-0 flex-1 basis-72 gap-4">
          {isBroken && (
            <p className="text-destructive">
              {PROVIDER_NAMES[config.provider]} turned your key down, so
              customers aren’t getting emails. Connect a new one, then retry
              what failed from the email log.
            </p>
          )}
          {config ? (
            <Facts
              items={[
                ['Provider', PROVIDER_NAMES[config.provider]],
                ['From', `${config.fromName}, ${config.fromEmail}`],
                ['Replies go to', config.replyTo ?? config.fromEmail],
                ['Connected', formatDay(config.verifiedAt)],
              ]}
            />
          ) : (
            <p className="max-w-[52ch] text-muted-foreground">
              Connect Resend or Brevo, and customers get their tickets from your
              own address.
            </p>
          )}
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            render={
              <Button variant={config && !isBroken ? 'outline' : 'default'} />
            }
          >
            {config ? 'Change sender' : 'Connect email'}
          </DialogTrigger>
          <ConnectEmailDialog
            organizationName={organizationName}
            current={config}
            onDone={() => setOpen(false)}
          />
        </Dialog>
      </div>
    </Section>
  );
}

function TestEmails({ settings }: { settings: OrganizationSettings }) {
  const queryClient = useQueryClient();
  const { data: organization } = useOrganization();
  const save = useMutation({
    mutationFn: (sendTestEmailsToMe: boolean) =>
      api.organization.updateSettings({ sendTestEmailsToMe }),
    onSuccess: (saved) =>
      queryClient.setQueryData(ORGANIZATION_SETTINGS_KEY, saved),
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <Section title="Test mode">
      <label className="flex cursor-pointer items-start justify-between gap-6">
        <span className="max-w-[56ch]">
          <span className="block font-semibold">
            Send test-mode emails to me
          </span>
          <span className="text-muted-foreground">
            They go to{' '}
            {organization?.notificationEmail ?? 'your warnings email'} instead
            of the customer.
          </span>
        </span>
        <Switch
          checked={
            save.isPending ? save.variables : settings.sendTestEmailsToMe
          }
          onCheckedChange={(checked) => save.mutate(checked)}
        />
      </label>
      <p className="text-sm text-muted-foreground">
        Sent or not, you can read all test emails in the{' '}
        <TextLink href="/settings/email-log">email log</TextLink>.
      </p>
    </Section>
  );
}

export function EmailSettings() {
  const { data: session } = useSession();
  const mode = useModeStore((state) => state.mode);
  const config = useMailConfig();
  const settings = useOrganizationSettings();
  const billing = useBilling();
  if (!session?.organization) return null;
  const { name } = session.organization;

  return (
    <SettingsPage
      title="Email"
      intro={`Tickets, cancellations and refunds go out from your own address.${mode === 'test' ? ' Test and live mode share these settings.' : ''}`}
    >
      <Loaded query={config} what="Your sender">
        {(data) => <Sender config={data} organizationName={name} />}
      </Loaded>
      <Loaded query={settings} what="Your email settings">
        {(data) => (
          <>
            {billing.data && (
              <Branding
                settings={data}
                organizationName={name}
                isIncluded={billing.data.entitlements['email.branding']}
              />
            )}
            <TestEmails settings={data} />
          </>
        )}
      </Loaded>
    </SettingsPage>
  );
}
