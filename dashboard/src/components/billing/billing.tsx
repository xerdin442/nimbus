'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { toast } from 'sonner';
import { Loaded } from '@/components/settings/section';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useCheckout, useCheckoutReturn } from '@/hooks/use-checkout';
import { useNow } from '@/hooks/use-now';
import { useSession } from '@/hooks/use-session';
import { useBilling } from '@/hooks/use-settings';
import { BILLING_KEY } from '@/hooks/use-setup';
import { api } from '@/lib/api';
import {
  billingAlert,
  isLive,
  moveTo,
  planName,
  replacementOf,
} from '@/lib/billing';
import { errorMessage } from '@/lib/errors';
import { formatDay } from '@/lib/schedule';
import type { BillingOverview, Subscription } from '@/lib/types';
import { BillingNotice } from './billing-notice';
import { PlanDialog } from './plan-dialog';
import { Plans } from './plans';
import { SeasonPass } from './season-pass';
import { Usage } from './usage';

// The condition is spelled out so a normal build leaves the demo out entirely.
const DemoBilling =
  process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? dynamic(() => import('./demo-billing'))
    : null;

function PayNow({ planId }: { planId: string }) {
  const checkout = useCheckout(planId, api.billing.payNow);

  return (
    <LoadingButton
      loading={checkout.isPending || checkout.isSuccess}
      onClick={() =>
        checkout.mutate(undefined, {
          onError: (error) => toast.error(errorMessage(error)),
        })
      }
    >
      Pay now
    </LoadingButton>
  );
}

function CancelPlan({
  subscription: { plan, currentPeriodEnd },
}: {
  subscription: Subscription;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const cancel = useMutation({
    mutationFn: api.billing.cancel,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: BILLING_KEY });
      toast.success('Your plan won’t renew');
    },
  });
  const until = currentPeriodEnd
    ? `until ${formatDay(currentPeriodEnd)}`
    : 'for the time you’ve paid for';

  return (
    <ConfirmDialog
      trigger={<Button variant="ghost">Cancel plan</Button>}
      title={`Cancel ${planName(plan)}?`}
      description={`It keeps working ${until}. After that, live sales stop but tickets you’ve sold still work at the door. This can’t be undone, but you can choose a plan again at any time after it ends.`}
      action="Cancel plan"
      dismiss="Keep it"
      error={cancel.error ? errorMessage(cancel.error) : undefined}
      pending={cancel.isPending}
      open={open}
      onOpenChange={setOpen}
      onConfirm={() => cancel.mutate()}
    />
  );
}

function Discontinued({ overview }: { overview: BillingOverview }) {
  const [open, setOpen] = useState(false);
  const replacement = replacementOf(overview);
  const move = replacement && moveTo(replacement, overview.subscription);

  return (
    <div className="grid justify-items-start gap-3">
      <p className="text-lg font-semibold text-destructive">
        This plan has been discontinued
      </p>
      {replacement && move && move !== 'current' && (
        <>
          <Button onClick={() => setOpen(true)}>Switch to current plan</Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <PlanDialog
              plan={replacement}
              move={move}
              overview={overview}
              onDone={() => setOpen(false)}
            />
          </Dialog>
        </>
      )}
    </div>
  );
}

function PassActions({ subscription }: { subscription: Subscription }) {
  const changeCard = useMutation({
    mutationFn: api.billing.cardLink,
    onSuccess: ({ link }) => window.location.assign(link),
    onError: (error) => toast.error(errorMessage(error)),
  });
  if (!isLive(subscription) || subscription.cancelAtPeriodEnd) return null;

  return (
    <div className="flex flex-wrap gap-3">
      <LoadingButton
        variant="outline"
        loading={changeCard.isPending || changeCard.isSuccess}
        onClick={() => changeCard.mutate()}
      >
        Change card
      </LoadingButton>
      <CancelPlan subscription={subscription} />
    </div>
  );
}

function Overview({ overview }: { overview: BillingOverview }) {
  const now = useNow();
  const payment = useCheckoutReturn();
  const { subscription, plans } = overview;
  const alert = billingAlert(overview);

  return (
    <>
      {payment ? (
        <p role="status" className="flex items-center gap-3 font-semibold">
          {payment === 'waiting' ? (
            <>
              <Loader2 aria-hidden className="size-5 shrink-0 animate-spin" />
              Waiting for Paystack to confirm your payment
            </>
          ) : (
            'Paystack hasn’t confirmed your payment yet. If you paid, your plan starts by itself when it does, so don’t pay twice.'
          )}
        </p>
      ) : (
        alert &&
        // The note under the plan says it, with the button.
        !(subscription?.isDiscontinued && subscription.status === 'active') && (
          <BillingNotice alert={alert}>
            {alert.needsPayment && <PayNow planId={subscription!.plan.id} />}
          </BillingNotice>
        )
      )}
      {subscription ? (
        <div className="grid gap-5">
          <SeasonPass
            // Punched afresh when the plan or its period changes.
            key={`${subscription.plan.id} ${subscription.status} ${subscription.currentPeriodStart}`}
            subscription={subscription}
            pending={plans.find(({ id }) => id === subscription.pendingPlanId)}
            now={now}
          />
          {!payment &&
            subscription.isDiscontinued &&
            !subscription.pendingPlanId && <Discontinued overview={overview} />}
          {!replacementOf(overview) && (
            <PassActions subscription={subscription} />
          )}
        </div>
      ) : (
        !payment && (
          <p className="max-w-[56ch] text-lg">
            Test mode is free for as long as you like. Choose a plan when you’re
            ready to sell real tickets.
          </p>
        )
      )}
      {subscription && <Usage overview={overview} />}
      {!payment && (
        <Plans
          key={`${subscription?.plan.id} ${subscription?.status}`}
          overview={overview}
        />
      )}
      {!subscription && <Usage overview={overview} />}
    </>
  );
}

export function Billing() {
  const { data: session } = useSession();
  const isOwner = session?.organization?.role === 'owner';
  const billing = useBilling(isOwner);
  if (!session?.organization) return null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">Billing</h1>
      {isOwner ? (
        <>
          <Loaded query={billing} what="Your plan">
            {(data) => <Overview overview={data} />}
          </Loaded>
          {DemoBilling && <DemoBilling />}
        </>
      ) : (
        <p className="text-lg text-muted-foreground">
          Only an owner can see billing.
        </p>
      )}
    </div>
  );
}
