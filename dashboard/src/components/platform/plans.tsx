'use client';

import { RefreshCw, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Loaded, Section, SettingsPage } from '@/components/settings/section';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { LoadingButton } from '@/components/shared/loading-button';
import { StatusDot } from '@/components/shared/status-dot';
import { Button } from '@/components/ui/button';
import {
  usePlatformChange,
  usePlatformPlans,
  usePlatformSession,
} from '@/hooks/use-platform';
import { discountText, EVERY, priceOf, TIER_NAMES } from '@/lib/billing';
import { errorMessage } from '@/lib/errors';
import { platformApi } from '@/lib/platform-api';
import {
  byTier,
  discountMismatch,
  planStatus,
  subscribedText,
} from '@/lib/platform-plans';
import type { PlanStatus, PlatformPlan } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AddPlan } from './add-plan';
import { EditPlan } from './edit-plan';
import { ago, ARRIVES, toastError, turnDelay } from './rows';

function RefreshPrices() {
  const refresh = usePlatformChange(
    platformApi.refreshPrices,
    ({ changed, failed }) => {
      const result = changed
        ? `${changed} ${changed === 1 ? 'price' : 'prices'} changed`
        : 'No prices changed';
      if (failed.length) {
        toast.error(`${result}, and some couldn’t be checked`, {
          description: failed
            .map(({ name, reason }) => `${name}: ${reason}`)
            .join('. '),
        });
      } else {
        toast.success(result);
      }
    },
  );

  return (
    <LoadingButton
      variant="outline"
      loading={refresh.isPending}
      onClick={() => refresh.mutate(undefined, { onError: toastError })}
    >
      {!refresh.isPending && <RefreshCw />}
      Refresh prices
    </LoadingButton>
  );
}

function StatusButton({
  plan: { id, name },
  to,
  label,
  done,
}: {
  plan: PlatformPlan;
  to: PlanStatus;
  label: string;
  /** "is on sale" */
  done: string;
}) {
  const change = usePlatformChange(platformApi.changePlan, () =>
    toast.success(`${name} ${done}`),
  );

  return (
    <LoadingButton
      variant="ghost"
      size="sm"
      loading={change.isPending}
      onClick={() => change.mutate({ id, status: to }, { onError: toastError })}
      aria-label={`${label}: ${name}`}
    >
      {label}
    </LoadingButton>
  );
}

function RetireButton({ plan }: { plan: PlatformPlan }) {
  const { id, name, subscribers } = plan;
  const [open, setOpen] = useState(false);
  const retire = usePlatformChange(platformApi.changePlan, () => {
    setOpen(false);
    toast.success(`${name} is retired`);
  });

  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Retire: ${name}`}>
          Retire
        </Button>
      }
      title={`Retire ${name}?`}
      description={
        subscribers
          ? `No one new can choose it. ${subscribedText(plan)}. We’ll email them to switch to its replacement, and their plan ends at their next renewal date.`
          : 'No one can choose it. You can restore it later.'
      }
      action="Retire"
      error={retire.error ? errorMessage(retire.error) : undefined}
      pending={retire.isPending}
      open={open}
      onOpenChange={(isOpen) => {
        retire.reset();
        setOpen(isOpen);
      }}
      onConfirm={() => retire.mutate({ id, status: 'retired' })}
    />
  );
}

/** Shown when the card promises a discount that paying yearly doesn't give. */
function MismatchWarning({
  plan: { id, name, discount },
  real,
  canEdit,
}: {
  plan: PlatformPlan;
  real: number;
  canEdit: boolean;
}) {
  const fix = usePlatformChange(platformApi.changePlan, () =>
    toast.success(
      real ? `${name} now shows ${discountText(real)}` : `Discount taken off`,
    ),
  );

  return (
    <div className="flex basis-full flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-secondary px-4 py-3 text-sm">
      <p className="flex min-w-0 flex-1 basis-72 gap-2.5">
        <TriangleAlert
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-destructive"
        />
        <span>
          Cinemas see “Save {discountText(discount!)}”, but paying yearly{' '}
          {real ? `saves ${discountText(real)}` : 'saves nothing'} at today’s
          prices.
        </span>
      </p>
      {canEdit && (
        <LoadingButton
          variant="outline"
          size="sm"
          loading={fix.isPending}
          onClick={() =>
            fix.mutate({ id, discount: real || null }, { onError: toastError })
          }
        >
          {real ? `Show ${discountText(real)}` : 'Take the discount off'}
        </LoadingButton>
      )}
    </div>
  );
}

function PlanRow({
  plan,
  plans,
  canEdit,
  turn,
}: {
  plan: PlatformPlan;
  plans: PlatformPlan[];
  canEdit: boolean;
  turn: number;
}) {
  const { name, interval, status, planCode, discount } = plan;
  const { tone, label } = planStatus(plan);
  const price = priceOf(plan);
  const real = discountMismatch(plan, plans);

  return (
    <li
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-6 gap-y-4 py-5',
        ARRIVES,
      )}
      style={turnDelay(turn)}
    >
      <div className="grid min-w-0 flex-1 basis-72 gap-1">
        <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-lg font-semibold wrap-anywhere">{name}</span>
          <StatusDot tone={tone} label={label} />
        </h3>
        <p>
          {price ? (
            <>
              {price} {EVERY[interval]}
              {discount !== null && `, shown as ${discountText(discount)} off`}
            </>
          ) : (
            `Billed ${interval === 'annually' ? 'yearly' : 'monthly'}`
          )}
        </p>
        <p className="text-sm text-muted-foreground">
          {subscribedText(plan)}
          {plan.syncedAt && `, price checked ${ago(plan.syncedAt)}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 max-sm:-ml-2.5">
        {!canEdit ? null : status === 'retired' ? (
          <StatusButton
            plan={plan}
            to="hidden"
            label="Restore"
            done="is restored, and hidden for now"
          />
        ) : (
          <>
            {status === 'on_sale' ? (
              <StatusButton
                plan={plan}
                to="hidden"
                label="Hide"
                done="is hidden"
              />
            ) : (
              planCode && (
                <StatusButton
                  plan={plan}
                  to="on_sale"
                  label="Put on sale"
                  done="is on sale"
                />
              )
            )}
            <RetireButton plan={plan} />
          </>
        )}
        <EditPlan plan={plan} plans={plans} canEdit={canEdit} />
      </div>
      {real !== null && (
        <MismatchWarning plan={plan} real={real} canEdit={canEdit} />
      )}
    </li>
  );
}

export function Plans() {
  const { data: session } = usePlatformSession();
  const query = usePlatformPlans();
  if (!session) return null;
  const canEdit = session.isSuperAdmin;

  return (
    <SettingsPage
      title="Plans"
      intro={`What cinemas pay to use Nimbus. Prices come from Paystack, and only plans on sale can be chosen. Each Enterprise plan is for one cinema, and no other cinema sees it.${canEdit ? '' : ' Only the super admin can change plans.'}`}
      action={
        query.data && (
          <div className="flex flex-wrap gap-3">
            <RefreshPrices />
            {canEdit && <AddPlan plans={query.data} />}
          </div>
        )
      }
    >
      <Loaded query={query} what="The plans">
        {(plans) => {
          const ordered = byTier(plans);
          const turns = ordered.flatMap((group) => group.plans);
          return ordered.map((group) => (
            <Section key={group.tier} title={TIER_NAMES[group.tier]}>
              <ul className="-mt-5 divide-y">
                {group.plans.map((plan) => (
                  <PlanRow
                    key={plan.id}
                    plan={plan}
                    plans={plans}
                    canEdit={canEdit}
                    turn={turns.indexOf(plan)}
                  />
                ))}
              </ul>
            </Section>
          ));
        }}
      </Loaded>
    </SettingsPage>
  );
}
