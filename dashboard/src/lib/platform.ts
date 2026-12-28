import type { PlatformAdmin, PlatformLog } from './types';

/** Waiting to join. Being blocked comes first: they can't, for now. */
export const isInvited = ({
  isSuperAdmin,
  isBlocked,
  joinedAt,
}: PlatformAdmin): boolean => !isSuperAdmin && !isBlocked && !joinedAt;

export const isExpired = (
  { inviteExpiresAt }: PlatformAdmin,
  now: number,
): boolean => inviteExpiresAt !== null && Date.parse(inviteExpiresAt) <= now;

/** Someone who was never invited, and is only listed because they kept guessing codes. */
export const isStranger = ({
  isSuperAdmin,
  joinedAt,
  inviteExpiresAt,
}: PlatformAdmin): boolean => !isSuperAdmin && !joinedAt && !inviteExpiresAt;

/** "ada@example.com invited tunde@example.com", with "You" for the reader. */
export const describeLog = (
  { action, actorEmail, target }: PlatformLog,
  me: string,
): string => {
  const actor = actorEmail === me ? 'You' : (actorEmail ?? 'Nimbus');
  const whom = target === me ? 'you' : target;
  const subject = target === me ? 'You' : target;

  switch (action) {
    case 'admin.invited':
      return `${actor} invited ${whom}`;
    case 'admin.joined':
      return `${subject} signed in for the first time`;
    case 'admin.removed':
      return actorEmail
        ? `${actor} removed ${whom}`
        : `${subject} lost access when the super admin changed`;
    case 'admin.blocked':
      return `${subject} ${target === me ? 'were' : 'was'} blocked after three wrong codes`;
    case 'admin.unblocked':
      return `${actor} unblocked ${whom}`;
  }
};
