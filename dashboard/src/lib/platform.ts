import { discountText } from './billing';
import { formatDay } from './schedule';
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
  { action, actorEmail, target, details }: PlatformLog,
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
    case 'plan.added':
      return `${actor} added ${target}`;
    case 'plan.code_changed':
      return details?.from
        ? `${actor} moved ${target} from ${details.from} to ${details.to}`
        : `${actor} connected ${target} to ${details?.to}`;
    case 'plan.discount_changed':
      return details?.to
        ? `${actor} set the discount on ${target} to ${discountText(Number(details.to))}`
        : `${actor} took the discount off ${target}`;
    case 'plan.limits_changed':
      return `${actor} changed what ${target} includes`;
    case 'plan.shown':
      return `${actor} put ${target} on sale`;
    case 'plan.hidden':
      return `${actor} hid ${target}`;
    case 'plan.retired':
      return `${actor} retired ${target}`;
    case 'plan.restored':
      return `${actor} restored ${target}`;
    case 'cinema.limits_changed':
      return `${actor} changed ${target}’s limits: ${details?.reason}`;
    case 'cinema.payment_deadline_extended':
      return `${actor} gave ${target} until ${formatDay(String(details?.to))} to pay`;
    case 'payment.matched':
      return `${actor} matched ${details?.from ?? 'a payment'} to ${target}`;
    case 'payment.retried':
      return `${actor} got a payment from ${target} through`;
    case 'payment.ignored':
      return `${actor} ignored a payment from ${target}`;
  }
};
