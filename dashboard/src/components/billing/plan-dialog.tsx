'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCheckout } from '@/hooks/use-checkout';
import { useSession } from '@/hooks/use-session';
import { BILLING_KEY } from '@/hooks/use-setup';
import { api } from '@/lib/api';
import {
  EVERY,
  planName,
  type PlanMove,
  priceOf,
  TIER_NAMES,
  toRemove,
} from '@/lib/billing';
import { errorMessage } from '@/lib/errors';
import { formatDay } from '@/lib/schedule';
import { billingEmailSchema } from '@/lib/schema';
import type {
  BillingOverview,
  Plan,
  PlanChoice,
  Subscription,
} from '@/lib/types';

const PAY_TITLES = {
  subscribe: 'Start',
  switch: 'Switch to',
  upgrade: 'Upgrade to',
};

/** Subscribing and upgrading are both paid for on Paystack's page. */
function Pay({
  plan,
  move,
  current,
  billingEmail,
}: {
  plan: Plan;
  move: keyof typeof PAY_TITLES;
  current?: Plan;
  billingEmail: string | null;
}) {
  const { data: session } = useSession();
  const form = useForm({
    resolver: zodResolver(billingEmailSchema),
    defaultValues: { billingEmail: billingEmail ?? session?.user.email ?? '' },
  });
  const choice = (): PlanChoice => ({
    planId: plan.id,
    billingEmail: form.getValues('billingEmail'),
  });
  const checkout = useCheckout(plan.id, () =>
    move === 'subscribe'
      ? api.billing.subscribe(choice())
      : api.billing.upgrade(choice()),
  );
  const price = priceOf(plan)!;

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          {PAY_TITLES[move]} {planName(plan)}
        </DialogTitle>
        <DialogDescription>
          {price} today, then {price} {EVERY[plan.interval]} until you cancel.{' '}
          {move === 'upgrade' &&
            `It starts as soon as you pay. What’s left of ${planName(current!)} isn’t refunded.`}
        </DialogDescription>
      </DialogHeader>
      <form
        onSubmit={form.handleSubmit(() => checkout.mutate())}
        noValidate
        className="grid gap-5"
      >
        <Field
          label="Billing email"
          hint="For payment reminders and Paystack’s receipts."
          error={form.formState.errors.billingEmail?.message}
        >
          <Input
            type="email"
            autoComplete="email"
            {...form.register('billingEmail')}
          />
        </Field>
        <FormError
          message={checkout.error ? errorMessage(checkout.error) : undefined}
        />
        <LoadingButton
          type="submit"
          loading={checkout.isPending || checkout.isSuccess}
        >
          Pay with Paystack
        </LoadingButton>
      </form>
    </DialogContent>
  );
}

/** A smaller or replacement plan starts when this one runs out, if the cinema fits it. */
function MoveLater({
  plan,
  isSwitch,
  subscription,
  usage,
  onDone,
}: {
  plan: Plan;
  isSwitch: boolean;
  subscription: Subscription;
  usage: BillingOverview['usage'];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: BILLING_KEY });
  const change = useMutation({
    mutationFn: () =>
      isSwitch ? api.billing.switchPlan() : api.billing.downgrade(plan.id),
    onSuccess: async ({ startsAt }) => {
      await refresh();
      toast.success(`${planName(plan)} starts ${formatDay(startsAt)}`);
      onDone();
    },
    // Someone may have added a location since the page loaded.
    onError: () => void refresh(),
  });

  const { plan: current, currentPeriodEnd } = subscription;
  const extras = toRemove(usage, plan.entitlements);
  if (extras.length) {
    return (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Make room for {TIER_NAMES[plan.tier]}</DialogTitle>
          <DialogDescription>
            Your cinema is bigger than this plan allows. Do this first, then
            come back:
          </DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2">
          {extras.map(({ key, href, text }) => (
            <li key={key}>
              <TextLink href={href}>{text}</TextLink>
            </li>
          ))}
        </ul>
        <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
      </DialogContent>
    );
  }

  const isSmaller = plan.tier !== current.tier;
  const title = `${isSwitch ? 'Switch' : 'Move'} to ${planName(plan)}`;
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          You keep {isSwitch ? 'your current plan' : planName(current)}
          {currentPeriodEnd && ` until ${formatDay(currentPeriodEnd)}`}, then
          pay {priceOf(plan)} {EVERY[plan.interval]}
          {isSwitch && ' with the same card'}.{' '}
          {isSmaller &&
            `You can’t add more than ${TIER_NAMES[plan.tier]} allows from today, and importing from TMDB, report downloads and email styling stop when it starts.`}
        </DialogDescription>
      </DialogHeader>
      <FormError
        message={change.error ? errorMessage(change.error) : undefined}
      />
      <LoadingButton loading={change.isPending} onClick={() => change.mutate()}>
        {title}
      </LoadingButton>
    </DialogContent>
  );
}

export function PlanDialog({
  plan,
  move,
  overview: { subscription, usage, billingEmail },
  onDone,
}: {
  plan: Plan;
  move: Exclude<PlanMove, 'current'>;
  overview: BillingOverview;
  onDone: () => void;
}) {
  // A plan with a missed payment has no renewal to move at.
  const isLater =
    move === 'downgrade' ||
    (move === 'switch' && subscription?.status === 'active');
  return isLater ? (
    <MoveLater
      plan={plan}
      isSwitch={move === 'switch'}
      subscription={subscription!}
      usage={usage}
      onDone={onDone}
    />
  ) : (
    <Pay
      plan={plan}
      move={move}
      current={subscription?.plan}
      billingEmail={billingEmail}
    />
  );
}
