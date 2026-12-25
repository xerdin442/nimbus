'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Seat } from '@/components/shared/seat';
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
import { useLocations } from '@/hooks/use-locations';
import { useSession } from '@/hooks/use-session';
import { TEAM_KEY, useBilling, useTeam } from '@/hooks/use-settings';
import { canManageMember } from '@/lib/access';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { roleLabel } from '@/lib/nav';
import { invitationSchema } from '@/lib/schema';
import type {
  Access,
  Invitation,
  InvitationSent,
  Location,
  Member,
  Session,
  Team as TeamMembers,
} from '@/lib/types';
import {
  AccessFields,
  accessOf,
  type AccessDraft,
  isIncomplete,
} from './access-fields';
import { Loaded, Section, SettingsPage } from './section';

/** Past this many, a row of seats says less than the number does. */
const MAX_SEATS = 50;
const PICK_LOCATION = 'Pick at least one location.';

const useTeamChange = <T,>(
  change: () => Promise<T>,
  onDone: (result: T) => void,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: TEAM_KEY });
      onDone(result);
    },
  });
};

const announce = ({ emailSent, invitation: { email } }: InvitationSent) =>
  emailSent
    ? toast.success(`Invitation sent to ${email}`)
    : toast.error('The invitation email didn’t go out', {
        description: 'They’re on your list, so you can send it again there.',
      });

function InviteForm({
  actor,
  locations,
  onDone,
}: {
  actor: Access;
  locations: Location[];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm({
    resolver: zodResolver(invitationSchema),
    defaultValues: { email: '' },
  });
  const [draft, setDraft] = useState<AccessDraft>({
    role: 'staff',
    isEverywhere: false,
    locationIds: locations.length === 1 ? [locations[0].id] : [],
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ email }) => {
    if (isIncomplete(draft)) {
      form.setError('root', { message: PICK_LOCATION });
      return;
    }
    try {
      const sent = await api.team.invite({ email, ...accessOf(draft) });
      await queryClient.invalidateQueries({ queryKey: TEAM_KEY });
      announce(sent);
      onDone();
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <Field label="Their email" error={errors.email?.message}>
        <Input
          autoFocus
          type="email"
          autoComplete="off"
          {...form.register('email')}
        />
      </Field>
      <AccessFields
        isJoining
        actor={actor}
        locations={locations}
        draft={draft}
        onChange={(next) => {
          form.clearErrors('root');
          setDraft(next);
        }}
      />
      <FormError message={errors.root?.message} />
      <LoadingButton type="submit" loading={isSubmitting}>
        Send invitation
      </LoadingButton>
    </form>
  );
}

function InviteDialog(props: { actor: Access; locations: Location[] }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <UserPlus />
        Invite someone
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Invite someone</DialogTitle>
          <DialogDescription>
            We’ll email them a link to join. It works for seven days.
          </DialogDescription>
        </DialogHeader>
        <InviteForm {...props} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  member,
  actor,
  locations,
  onDone,
}: {
  member: Member;
  actor: Access;
  locations: Location[];
  onDone: () => void;
}) {
  const [draft, setDraft] = useState<AccessDraft>({
    role: member.role,
    isEverywhere: member.locationIds.length === 0,
    locationIds: member.locationIds,
  });
  const save = useTeamChange(
    () => api.team.update(member.userId, accessOf(draft)),
    () => {
      toast.success(`${member.name}’s access changed`);
      onDone();
    },
  );

  return (
    <div className="grid gap-5">
      <AccessFields
        isJoining={false}
        actor={actor}
        locations={locations}
        draft={draft}
        onChange={(next) => {
          save.reset();
          setDraft(next);
        }}
      />
      <FormError
        message={
          isIncomplete(draft)
            ? PICK_LOCATION
            : save.error
              ? errorMessage(save.error)
              : undefined
        }
      />
      <LoadingButton
        disabled={isIncomplete(draft)}
        loading={save.isPending}
        onClick={() => save.mutate()}
      >
        Save access
      </LoadingButton>
    </div>
  );
}

function EditDialog(props: {
  member: Member;
  actor: Access;
  locations: Location[];
}) {
  const [open, setOpen] = useState(false);
  const { name } = props.member;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label={`Change ${name}’s access`}
          />
        }
      >
        Change access
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>
            Choose what they can do, and where.
          </DialogDescription>
        </DialogHeader>
        <EditForm {...props} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function RemoveButton({ member }: { member: Member }) {
  const [open, setOpen] = useState(false);
  const { name, userId } = member;
  const remove = useTeamChange(
    () => api.team.remove(userId),
    () => {
      setOpen(false);
      toast.success(`${name} removed`);
    },
  );

  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Remove ${name}`}>
          Remove
        </Button>
      }
      title={`Remove ${name}?`}
      description="They lose access straight away. Their sales stay in your records, and you can invite them back."
      action="Remove"
      error={remove.error ? errorMessage(remove.error) : undefined}
      pending={remove.isPending}
      open={open}
      onOpenChange={(isOpen) => {
        remove.reset();
        setOpen(isOpen);
      }}
      onConfirm={() => remove.mutate()}
    />
  );
}

/** "Manager, Lagoon Lekki and Lagoon Surulere" */
const accessLabel = ({ role, locationIds }: Access, locations: Location[]) => {
  const names = locations
    .filter(({ id }) => locationIds.includes(id))
    .map(({ name }) => name);
  const places = names.length
    ? new Intl.ListFormat('en').format(names)
    : 'every location';
  return `${roleLabel(role, locationIds)}, ${places}`;
};

function Person({
  title,
  detail,
  access,
  note,
  children,
}: {
  title: React.ReactNode;
  detail?: string;
  access: string;
  note?: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-semibold wrap-anywhere">{title}</p>
        {detail && (
          <p className="text-sm wrap-anywhere text-muted-foreground">
            {detail}
          </p>
        )}
        <p className="mt-1 text-sm">{access}</p>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      <div className="flex gap-2">{children}</div>
    </li>
  );
}

function InvitationRow({
  invitation,
  access,
  canChange,
}: {
  invitation: Invitation;
  access: string;
  canChange: boolean;
}) {
  const { id, email, expiresAt } = invitation;
  const resend = useTeamChange(() => api.team.resendInvitation(id), announce);
  const cancel = useTeamChange(
    () => api.team.cancelInvitation(id),
    () => toast.success(`Invitation to ${email} cancelled`),
  );
  const onError = (error: Error) => toast.error(errorMessage(error));

  return (
    <Person
      title={email}
      access={access}
      note={`Link expires ${formatDistanceToNowStrict(new Date(expiresAt), { addSuffix: true })}`}
    >
      {canChange && (
        <>
          <LoadingButton
            variant="outline"
            size="sm"
            loading={resend.isPending}
            onClick={() => resend.mutate(undefined, { onError })}
            aria-label={`Send the invitation to ${email} again`}
          >
            Send again
          </LoadingButton>
          <LoadingButton
            variant="ghost"
            size="sm"
            loading={cancel.isPending}
            onClick={() => cancel.mutate(undefined, { onError })}
            aria-label={`Cancel the invitation to ${email}`}
          >
            Cancel
          </LoadingButton>
        </>
      )}
    </Person>
  );
}

/** The plan's places as a row of seats: lit for people, outlined in yellow for invitations. */
function Places({
  members,
  invitations,
  limit,
}: {
  members: number;
  invitations: number;
  limit: number;
}) {
  const left = Math.max(0, limit - members - invitations);

  return (
    <div className="grid gap-3">
      {limit <= MAX_SEATS && (
        <div aria-hidden className="-ml-1 flex flex-wrap gap-1.5">
          {Array.from({ length: limit }, (_, i) => (
            <span
              key={i}
              className="pop [animation-delay:calc(var(--turn)*45ms)] [animation-fill-mode:backwards]"
              style={{ '--turn': i } as React.CSSProperties}
            >
              <Seat
                taken={i < members}
                className={
                  i >= members && i < members + invitations
                    ? 'size-8 text-tungsten'
                    : 'size-8'
                }
              />
            </span>
          ))}
        </div>
      )}
      <p className="text-muted-foreground">
        {members + invitations} of the {limit} places on your plan are taken
        {invitations > 0 &&
          `, counting ${invitations === 1 ? 'one invitation' : `${invitations} invitations`}`}
        . {left === 0 && 'Remove someone or upgrade to invite more people.'}
      </p>
    </div>
  );
}

function TeamList({
  team: { members, invitations },
  session,
}: {
  team: TeamMembers;
  session: Session;
}) {
  const actor = session.organization!;
  const active = useLocations(false);
  const archived = useLocations(true);
  const billing = useBilling(actor.role === 'owner');
  const locations = active.data ?? [];
  const everywhere = [...locations, ...(archived.data ?? [])];

  return (
    <>
      {billing.data && (
        <Places
          members={members.length}
          invitations={invitations.length}
          limit={billing.data.entitlements['members.max']}
        />
      )}
      <Section title="People">
        <ul className="-mt-5 divide-y">
          {members.map((member) => {
            const isMe = member.userId === session.user.id;
            return (
              <Person
                key={member.userId}
                title={
                  <>
                    {member.name}
                    {isMe && (
                      <span className="font-normal text-muted-foreground">
                        {' '}
                        (you)
                      </span>
                    )}
                  </>
                }
                detail={member.email}
                access={accessLabel(member, everywhere)}
              >
                {!isMe && canManageMember(actor, member) && (
                  <>
                    <EditDialog
                      member={member}
                      actor={actor}
                      locations={everywhere.filter(
                        ({ id, archivedAt }) =>
                          !archivedAt || member.locationIds.includes(id),
                      )}
                    />
                    <RemoveButton member={member} />
                  </>
                )}
              </Person>
            );
          })}
        </ul>
      </Section>
      {invitations.length > 0 && (
        <Section title="Invited">
          <ul className="-mt-5 divide-y">
            {invitations.map((invitation) => (
              <InvitationRow
                key={invitation.id}
                invitation={invitation}
                access={accessLabel(invitation, everywhere)}
                canChange={canManageMember(actor, invitation)}
              />
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

export function Team() {
  const { data: session } = useSession();
  const team = useTeam();
  const locations = useLocations(false);
  if (!session?.organization) return null;

  return (
    <SettingsPage
      title="Team"
      action={
        locations.data && (
          <InviteDialog
            actor={session.organization}
            locations={locations.data}
          />
        )
      }
    >
      <Loaded query={team} what="Your team">
        {(data) => <TeamList team={data} session={session} />}
      </Loaded>
    </SettingsPage>
  );
}
