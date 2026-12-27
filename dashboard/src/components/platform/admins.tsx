'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { formatDistanceToNowStrict } from 'date-fns';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Log } from '@/components/settings/log';
import { Loaded, Section, SettingsPage } from '@/components/settings/section';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { StatusDot, type Tone } from '@/components/shared/status-dot';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  usePlatformAdmins,
  usePlatformChange,
  usePlatformLogs,
} from '@/hooks/use-platform';
import { errorMessage } from '@/lib/errors';
import { describeLog, isExpired, isInvited, isStranger } from '@/lib/platform';
import { platformApi } from '@/lib/platform-api';
import { platformEmailSchema } from '@/lib/schema';
import type { PlatformAdmin, PlatformLog, PlatformSession } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Rows come in one after another. Later ones don't keep people waiting. */
const ARRIVES =
  'animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-backwards duration-300';
const turnDelay = (turn: number) => ({
  animationDelay: `${Math.min(turn, 12) * 60}ms`,
});

const ago = (at: string) =>
  formatDistanceToNowStrict(new Date(at), { addSuffix: true });

const toastError = (error: Error) => toast.error(errorMessage(error));

const announce = ({
  emailSent,
  admin: { email },
}: {
  emailSent: boolean;
  admin: PlatformAdmin;
}) =>
  emailSent
    ? toast.success(`Invitation sent to ${email}`)
    : toast.error('The invitation email didn’t go out', {
        description: 'They’re on the list, so you can send it again there.',
      });

function InviteDialog() {
  const [open, setOpen] = useState(false);
  const form = useForm({
    resolver: zodResolver(platformEmailSchema),
    defaultValues: { email: '' },
  });
  const invite = usePlatformChange(platformApi.invite, (sent) => {
    announce(sent);
    setOpen(false);
    form.reset();
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        invite.reset();
        form.reset();
        setOpen(isOpen);
      }}
    >
      <DialogTrigger render={<Button />}>
        <UserPlus />
        Invite an admin
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite an admin</DialogTitle>
          <DialogDescription>
            They’ll have 24 hours to sign in. Admins can do everything here
            except manage other admins.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(({ email }) => invite.mutate(email))}
          noValidate
          className="grid gap-5"
        >
          <Field
            label="Their email"
            error={form.formState.errors.email?.message}
          >
            <Input
              autoFocus
              type="email"
              autoComplete="off"
              {...form.register('email')}
            />
          </Field>
          <FormError
            message={invite.error ? errorMessage(invite.error) : undefined}
          />
          <LoadingButton type="submit" loading={invite.isPending}>
            Send invitation
          </LoadingButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RemoveButton({ admin: { id, email } }: { admin: PlatformAdmin }) {
  const [open, setOpen] = useState(false);
  const remove = usePlatformChange(platformApi.remove, () => {
    setOpen(false);
    toast.success(`${email} removed`);
  });

  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Remove ${email}`}>
          Remove
        </Button>
      }
      title="Remove this admin?"
      description={`${email} is signed out straight away and can’t sign in again unless you invite them back.`}
      action="Remove"
      error={remove.error ? errorMessage(remove.error) : undefined}
      pending={remove.isPending}
      open={open}
      onOpenChange={(isOpen) => {
        remove.reset();
        setOpen(isOpen);
      }}
      onConfirm={() => remove.mutate(id)}
    />
  );
}

function InvitationButtons({ admin: { id, email } }: { admin: PlatformAdmin }) {
  const resend = usePlatformChange(platformApi.invite, announce);
  const cancel = usePlatformChange(platformApi.remove, () =>
    toast.success(`Invitation to ${email} cancelled`),
  );

  return (
    <>
      <LoadingButton
        variant="outline"
        size="sm"
        loading={resend.isPending}
        onClick={() => resend.mutate(email, { onError: toastError })}
        aria-label={`Send the invitation to ${email} again`}
      >
        Send again
      </LoadingButton>
      <LoadingButton
        variant="ghost"
        size="sm"
        loading={cancel.isPending}
        onClick={() => cancel.mutate(id, { onError: toastError })}
        aria-label={`Cancel the invitation to ${email}`}
      >
        Cancel
      </LoadingButton>
    </>
  );
}

function UnblockButton({ admin }: { admin: PlatformAdmin }) {
  const { id, email } = admin;
  const unblock = usePlatformChange(platformApi.unblock, () =>
    toast.success(`${email} unblocked`, {
      description: isStranger(admin)
        ? 'They still can’t sign in unless you invite them.'
        : undefined,
    }),
  );

  return (
    <LoadingButton
      variant="outline"
      size="sm"
      loading={unblock.isPending}
      onClick={() => unblock.mutate(id, { onError: toastError })}
      aria-label={`Unblock ${email}`}
    >
      Unblock
    </LoadingButton>
  );
}

/** What someone's row says about them. */
const statusOf = (
  admin: PlatformAdmin,
): { tone: Tone; label: string; note: string } => {
  const { isSuperAdmin, isBlocked, blockedAt, inviteExpiresAt, lastSignInAt } =
    admin;
  if (isBlocked) {
    return {
      tone: 'bad',
      label: 'Blocked',
      note: `${isStranger(admin) ? 'Never invited' : isSuperAdmin ? 'Super admin' : 'Admin'}, blocked ${ago(blockedAt!)} after three wrong codes`,
    };
  }
  if (isInvited(admin)) {
    return isExpired(admin, Date.now())
      ? {
          tone: 'over',
          label: 'Expired',
          note: `Invitation ran out ${ago(inviteExpiresAt!)}`,
        }
      : {
          tone: 'waiting',
          label: 'Invited',
          note: `Invitation runs out ${ago(inviteExpiresAt!)}`,
        };
  }
  return {
    tone: 'good',
    label: isSuperAdmin ? 'Super admin' : 'Admin',
    note: lastSignInAt
      ? `Last signed in ${ago(lastSignInAt)}`
      : 'Hasn’t signed in yet',
  };
};

function AdminRow({
  admin,
  me,
  turn,
}: {
  admin: PlatformAdmin;
  me: PlatformSession;
  turn: number;
}) {
  const { tone, label, note } = statusOf(admin);

  return (
    <li
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4',
        ARRIVES,
      )}
      style={turnDelay(turn)}
    >
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-semibold wrap-anywhere">
          {admin.email}
          {admin.id === me.id && (
            <span className="font-normal text-muted-foreground"> (you)</span>
          )}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <StatusDot tone={tone} label={label} />
          <span className="text-sm text-muted-foreground">{note}</span>
        </div>
      </div>
      {me.isSuperAdmin && (
        <div className="flex gap-2">
          {admin.isBlocked ? (
            <UnblockButton admin={admin} />
          ) : isInvited(admin) ? (
            <InvitationButtons admin={admin} />
          ) : (
            !admin.isSuperAdmin && <RemoveButton admin={admin} />
          )}
        </div>
      )}
    </li>
  );
}

function AdminLists({
  admins,
  me,
}: {
  admins: PlatformAdmin[];
  me: PlatformSession;
}) {
  const people = admins.filter(({ isBlocked }) => !isBlocked);
  const blocked = admins.filter(({ isBlocked }) => isBlocked);

  return (
    <>
      <Section title="Admins">
        <ul className="-mt-5 divide-y">
          {people.map((admin, index) => (
            <AdminRow key={admin.id} admin={admin} me={me} turn={index} />
          ))}
        </ul>
      </Section>
      {blocked.length > 0 && (
        <Section title="Blocked">
          <ul className="-mt-5 divide-y">
            {blocked.map((admin, index) => (
              <AdminRow
                key={admin.id}
                admin={admin}
                me={me}
                turn={people.length + index}
              />
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function Activity({ me }: { me: PlatformSession }) {
  const logs = usePlatformLogs();

  return (
    <Section title="Activity">
      <Log<PlatformLog>
        list={logs}
        what="The activity"
        one="change"
        many="changes"
        empty="Nothing has changed yet."
      >
        {(log, index) => (
          <li
            key={log.id}
            className={cn('py-3 text-sm', ARRIVES)}
            style={turnDelay(index)}
          >
            <p className="wrap-anywhere">{describeLog(log, me.email)}</p>
            <time
              dateTime={log.createdAt}
              title={new Date(log.createdAt).toLocaleString('en-GB')}
              className="text-muted-foreground"
            >
              {ago(log.createdAt)}
            </time>
          </li>
        )}
      </Log>
    </Section>
  );
}

export function Admins({ session }: { session: PlatformSession }) {
  const admins = usePlatformAdmins();

  return (
    <SettingsPage
      title="Who runs Nimbus"
      intro={
        session.isSuperAdmin
          ? 'Only you can invite, remove or unblock people.'
          : 'Only the super admin can invite, remove or unblock people.'
      }
      action={session.isSuperAdmin && <InviteDialog />}
    >
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-16">
        <div className="grid content-start gap-12">
          <Loaded query={admins} what="The admins">
            {(data) => <AdminLists admins={data} me={session} />}
          </Loaded>
        </div>
        <Activity me={session} />
      </div>
    </SettingsPage>
  );
}
