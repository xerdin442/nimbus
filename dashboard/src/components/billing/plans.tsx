'use client';

import { Check } from 'lucide-react';
import { useState } from 'react';
import { Section } from '@/components/settings/section';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
  blockedMove,
  discountTag,
  EVERY,
  moveTo,
  plansFor,
  type PlanMove,
  priceOf,
  TIER_NAMES,
  yearlySaving,
} from '@/lib/billing';
import { countOf } from '@/lib/errors';
import { useSession } from '@/hooks/use-session';
import { formatMoney } from '@/lib/money';
import type {
  BillingOverview,
  Entitlements,
  Plan,
  PlanInterval,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { PlanDialog } from './plan-dialog';

/** Bigger cinemas agree a plan with Nimbus directly. */
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

const INTERVALS: { value: PlanInterval; label: string }[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'annually', label: 'Yearly' },
];

const ACTIONS: Record<Exclude<PlanMove, 'current'>, string> = {
  subscribe: 'Choose',
  switch: 'Switch to',
  upgrade: 'Upgrade to',
  downgrade: 'Move to',
};

const historyOf = (days: number) =>
  days >= 365
    ? `Up to ${Math.round(days / 365)} years of reports`
    : `Up to ${days} days of reports`;

const included = (limits: Entitlements): string[] => [
  `${limits['tickets.monthly'].toLocaleString('en')} live tickets a month`,
  `${countOf('locations.max', limits['locations.max'])} and ${countOf('screens.max', limits['screens.max'])}`,
  `${countOf('members.max', limits['members.max'])} on your team`,
  historyOf(limits['reports.history_days']),
  `${countOf('api_keys.live.max', limits['api_keys.live.max'])} and ${countOf('webhook_endpoints.live.max', limits['webhook_endpoints.live.max'])}`,
  ...(limits['reports.export'] ? ['Reports to download'] : []),
  ...(limits['email.branding'] ? ['Email branding and social links'] : []),
  ...(limits.tmdb_import ? ['Movie imports from TMDB'] : []),
];

function PlanTicket({
  plan,
  saving,
  overview: { subscription },
  onChoose,
}: {
  plan: Plan;
  /** What a year of it saves. */
  saving: number | null;
  overview: BillingOverview;
  onChoose: () => void;
}) {
  const move = moveTo(plan, subscription);
  const blocked = blockedMove(move, subscription);
  const price = priceOf(plan);
  const name = TIER_NAMES[plan.tier];
  const tag = discountTag(plan);
  const { data: session } = useSession();
  const isEnterprise = plan.tier === 'enterprise';

  return (
    <li
      className={cn(
        'flex flex-col md:row-span-2 md:grid md:grid-rows-subgrid md:gap-0',
        // Above the plans that everyone sees.
        isEnterprise && 'md:col-span-2 md:mb-6',
      )}
    >
      <div className="relative grid flex-1 content-start gap-6 rounded-t-xl bg-card p-6 pb-8 tear-bottom">
        {tag && (
          <p className="absolute top-0 right-0 rounded-tr-xl rounded-bl-xl bg-tungsten px-3 py-1.5 text-xs font-semibold text-[#0d2b2f]">
            {tag}
          </p>
        )}
        <div className="grid gap-3">
          <h3 className="type-heading text-4xl">{name}</h3>
          {isEnterprise && <p>Just for {session?.organization?.name}</p>}
          {price ? (
            <p>
              <span className="text-2xl font-semibold">{price}</span>{' '}
              {EVERY[plan.interval]}
            </p>
          ) : (
            <p className="text-muted-foreground">Not on sale yet</p>
          )}
          {saving !== null && (
            <p className="text-sm text-muted-foreground">
              {formatMoney(saving, plan.currency!)} less than paying monthly
            </p>
          )}
        </div>
        <ul
          className={cn(
            'grid gap-x-6 gap-y-2.5',
            isEnterprise && 'md:grid-cols-2',
          )}
        >
          {included(plan.entitlements).map((line) => (
            <li key={line} className="flex gap-3">
              <Check
                aria-hidden
                className="mt-1 size-4 shrink-0 text-muted-foreground"
              />
              {line}
            </li>
          ))}
        </ul>
      </div>
      <div className="grid gap-2 rounded-b-xl content-start border-t-2 border-dashed border-input bg-card p-6 tear-top">
        {move === 'current' ? (
          <p className="flex h-12 items-center justify-center font-semibold">
            You’re on this plan
          </p>
        ) : (
          <>
            <Button
              size="lg"
              variant={move === 'downgrade' ? 'outline' : 'default'}
              disabled={!price || blocked !== null}
              onClick={onChoose}
            >
              {ACTIONS[move]} {name}
            </Button>
            {blocked && (
              <p className="text-center text-sm text-muted-foreground">
                {blocked}
              </p>
            )}
          </>
        )}
      </div>
    </li>
  );
}

export function Plans({ overview }: { overview: BillingOverview }) {
  const { plans, subscription } = overview;
  const [interval, setInterval] = useState<PlanInterval>(
    subscription?.plan.interval ?? 'monthly',
  );
  const [open, setOpen] = useState(false);
  // Outlives `open` so the dialog keeps its content while it closes.
  const [chosen, setChosen] = useState<Plan | null>(null);
  const move = chosen && moveTo(chosen, subscription);

  return (
    <Section
      title="Plans"
      aside={
        <div role="group" aria-label="Pay" className="flex gap-1">
          {INTERVALS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={interval === value}
              onClick={() => setInterval(value)}
              className="h-9 cursor-pointer rounded-lg px-3 text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-secondary aria-pressed:text-foreground"
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      <ul className="grid gap-x-6 max-md:gap-y-6 md:grid-cols-2">
        {plansFor(plans, interval).map((plan) => (
          <PlanTicket
            key={plan.id}
            plan={plan}
            saving={
              plan.interval === 'annually'
                ? yearlySaving(plans, plan.tier)
                : null
            }
            overview={overview}
            onChoose={() => {
              setChosen(plan);
              setOpen(true);
            }}
          />
        ))}
      </ul>
      {CONTACT_EMAIL && !plans.some(({ tier }) => tier === 'enterprise') && (
        <p>
          Need more than Pro allows?{' '}
          <TextLink href={`mailto:${CONTACT_EMAIL}`}>Contact us</TextLink> about
          an Enterprise plan.
        </p>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        {chosen && move && move !== 'current' && (
          <PlanDialog
            key={chosen.id}
            plan={chosen}
            move={move}
            overview={overview}
            onDone={() => setOpen(false)}
          />
        )}
      </Dialog>
    </Section>
  );
}
