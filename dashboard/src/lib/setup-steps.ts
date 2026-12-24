import type {
  ApiKey,
  ConfigStatus,
  Organization,
  SubscriptionStatus,
} from './types';

export type StepId =
  | 'test-payments'
  | 'test-keys'
  | 'live-payments'
  | 'email'
  | 'plan'
  | 'live-keys';

/** `locked`: an earlier step has to be done first. */
export type StepStatus = 'done' | 'todo' | 'broken' | 'locked';

export interface SetupStep {
  id: StepId;
  status: StepStatus;
}

const fromConfig = (status: ConfigStatus | null): StepStatus =>
  status === 'verified' ? 'done' : status === 'broken' ? 'broken' : 'todo';

const hasActiveKey = (keys: ApiKey[]) => keys.some((key) => !key.revokedAt);

export function setupSteps(
  { verification }: Pick<Organization, 'verification'>,
  keys: { test: ApiKey[]; live: ApiKey[] },
  subscription: SubscriptionStatus | null,
): { test: SetupStep[]; live: SetupStep[] } {
  const subscribed = subscription === 'active' || subscription === 'past_due';

  return {
    test: [
      {
        id: 'test-payments',
        status: fromConfig(verification.paymentConfig.test),
      },
      { id: 'test-keys', status: hasActiveKey(keys.test) ? 'done' : 'todo' },
    ],
    live: [
      {
        id: 'live-payments',
        status: fromConfig(verification.paymentConfig.live),
      },
      { id: 'email', status: fromConfig(verification.mailConfig) },
      { id: 'plan', status: subscribed ? 'done' : 'todo' },
      {
        id: 'live-keys',
        status: hasActiveKey(keys.live)
          ? 'done'
          : verification.isVerified && subscribed
            ? 'todo'
            : 'locked',
      },
    ],
  };
}
