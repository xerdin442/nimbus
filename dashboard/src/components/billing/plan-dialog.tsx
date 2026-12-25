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
import { EVERY, planName, priceOf, TIER_NAMES, toRemove } from '@/lib/billing';
import { errorMessage } from '@/lib/errors';
import { formatDay } from '@/lib/schedule';
import { billingEmailSchema } from '@/lib/schema';
import type {
  BillingOverview,
  Plan,
  PlanChoice,
  Subscription,
} from '@/lib/types';

/** Subscribing and upgrading are both paid for on Paystack's page. */
function Pay({
  plan,
  from,
  billingEmail,
}: {
  plan: Plan;
  /** The plan being upgraded. */
  from?: Plan;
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
    from ? api.billing.upgrade(choice()) : api.billing.subscribe(choice()),
  );
  const price = priceOf(plan)!;

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          {from ? `Upgrade to ${planName(plan)}` : `Start ${planName(plan)}`}
        </DialogTitle>
        <DialogDescription>
          {price} today, then {price} {EVERY[plan.interval]} until you cancel.{' '}
          {from &&
            `It starts as soon as you pay. What’s left of ${planName(from)} isn’t refunded.`}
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

/** A smaller plan starts when this one runs out, and only if the cinema fits it. */
function Downgrade({
  plan,
  subscription,
  usage,
  onDone,
}: {
  plan: Plan;
  subscription: Subscription;
  usage: BillingOverview['usage'];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: BILLING_KEY });
  const downgrade = useMutation({
    mutationFn: () => api.billing.downgrade(plan.id),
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
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Move to {planName(plan)}</DialogTitle>
        <DialogDescription>
          You keep {planName(current)}
          {currentPeriodEnd && ` until ${formatDay(currentPeriodEnd)}`}, then
          pay {priceOf(plan)} {EVERY[plan.interval]}.{' '}
          {isSmaller &&
            `You can’t add more than ${TIER_NAMES[plan.tier]} allows from today, and importing from TMDB, report downloads and email styling stop when it starts.`}
        </DialogDescription>
      </DialogHeader>
      <FormError
        message={downgrade.error ? errorMessage(downgrade.error) : undefined}
      />
      <LoadingButton
        loading={downgrade.isPending}
        onClick={() => downgrade.mutate()}
      >
        Move to {planName(plan)}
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
  move: 'subscribe' | 'upgrade' | 'downgrade';
  overview: BillingOverview;
  onDone: () => void;
}) {
  return move === 'downgrade' ? (
    <Downgrade
      plan={plan}
      subscription={subscription!}
      usage={usage}
      onDone={onDone}
    />
  ) : (
    <Pay
      plan={plan}
      from={move === 'upgrade' ? subscription!.plan : undefined}
      billingEmail={billingEmail}
    />
  );
}
