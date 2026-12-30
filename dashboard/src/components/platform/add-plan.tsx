'use client';

import { useMutation } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { toast } from 'sonner';
import { Choice } from '@/components/settings/choice';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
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
import { usePlatformChange } from '@/hooks/use-platform';
import { EVERY, TIER_NAMES } from '@/lib/billing';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { platformApi } from '@/lib/platform-api';
import {
  byTier,
  draftOf,
  parseDiscount,
  parseLimits,
  realDiscount,
} from '@/lib/platform-plans';
import type {
  NewPlan,
  PaystackPlan,
  PlatformCinemaSummary,
  PlatformPlan,
} from '@/lib/types';
import { CinemaPicker } from './cinema-picker';
import {
  DISCOUNT_ERROR,
  DiscountField,
  LimitFields,
  showFirstError,
} from './plan-fields';

// The condition is spelled out so a normal build leaves the demo out entirely.
const DemoPlanCodes =
  process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? dynamic(() =>
        import('./demo-platform').then((demo) => demo.DemoPlanCodes),
      )
    : null;

const TIERS = Object.keys(TIER_NAMES) as NewPlan['tier'][];

function CodeStep({ onFound }: { onFound: (plan: PaystackPlan) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const lookup = useMutation({
    mutationFn: platformApi.lookupPlan,
    onSuccess: onFound,
    onError: (failure) => setError(errorMessage(failure)),
  });

  const find = (planCode: string) => {
    if (!/^PLN_\w+$/.test(planCode)) {
      setError('Plan codes start with PLN_');
      return;
    }
    lookup.mutate(planCode);
  };

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        find(code.trim());
      }}
    >
      <Field
        label="Paystack code"
        hint="On the plan’s page in Paystack"
        error={error}
      >
        <Input
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder="PLN_"
          value={code}
          onChange={({ target }) => {
            setError(undefined);
            setCode(target.value);
          }}
        />
      </Field>
      {DemoPlanCodes && (
        <DemoPlanCodes
          onPick={(example) => {
            setError(undefined);
            setCode(example);
          }}
        />
      )}
      <LoadingButton type="submit" loading={lookup.isPending}>
        Find the plan
      </LoadingButton>
    </form>
  );
}

function DetailsStep({
  found,
  plans,
  onDone,
}: {
  found: PaystackPlan;
  plans: PlatformPlan[];
  onDone: () => void;
}) {
  const isYearly = found.interval === 'annually';
  /** The tier's own plan is the best start: what's on sale comes first. Enterprise starts from Pro. */
  const startFor = (tier: NewPlan['tier']) => {
    const from = tier === 'enterprise' ? 'pro' : tier;
    return draftOf(
      (byTier(plans).find((group) => group.tier === from)?.plans ?? plans)[0]
        .entitlements,
    );
  };
  const [tier, setTier] = useState<NewPlan['tier']>('pro');
  const [draft, setDraft] = useState(() => startFor('pro'));
  const [cinema, setCinema] = useState<PlatformCinemaSummary | null>(null);
  const [discount, setDiscount] = useState('');
  const [errors, setErrors] = useState<{
    limits: ReturnType<typeof parseLimits>['errors'];
    discount?: string;
    cinema?: string;
  }>({ limits: {} });
  const add = usePlatformChange(platformApi.addPlan, (added) => {
    toast.success(`${added.name} added`, {
      description: `${added.cinema?.name ?? 'Cinemas'} can’t see it until you put it on sale.`,
    });
    onDone();
  });

  const submit = () => {
    const parsed = parseLimits(draft);
    const share = parseDiscount(discount);
    const isCinemaMissing = tier === 'enterprise' && !cinema;
    setErrors({
      limits: parsed.errors,
      discount: share === undefined ? DISCOUNT_ERROR : undefined,
      cinema: isCinemaMissing ? 'Choose a cinema from the list' : undefined,
    });
    if (!parsed.limits || share === undefined || isCinemaMissing) return;
    add.mutate({
      planCode: found.planCode,
      tier,
      ...(tier === 'enterprise' && { organizationId: cinema!.id }),
      entitlements: parsed.limits,
      ...(isYearly && { discount: share }),
    });
  };

  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
        showFirstError(event.currentTarget);
      }}
    >
      <div className="rounded-lg bg-secondary p-4">
        <p className="text-base font-semibold">{found.name}</p>
        <p>
          {formatMoney(found.amount, found.currency)} {EVERY[found.interval]}
        </p>
      </div>
      <fieldset>
        <legend className="mb-3 text-base font-semibold">Tier</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {TIERS.map((value) => (
            <Choice
              key={value}
              type="radio"
              name="tier"
              label={TIER_NAMES[value]}
              checked={tier === value}
              onChange={() => {
                setTier(value);
                setDraft(startFor(value));
                setErrors({ limits: {} });
              }}
            />
          ))}
        </div>
      </fieldset>
      {tier === 'enterprise' && (
        <Field
          label="Cinema"
          hint="Only this cinema can see and choose the plan."
          error={errors.cinema}
        >
          <CinemaPicker
            value={cinema}
            onChange={(picked) => {
              setCinema(picked);
              setErrors((current) => ({ ...current, cinema: undefined }));
              // A new price usually keeps the limits of the cinema's last plan.
              const last = plans.findLast(
                (plan) => picked && plan.cinema?.id === picked.id,
              );
              if (last) setDraft(draftOf(last.entitlements));
            }}
          />
        </Field>
      )}
      {isYearly && (
        <DiscountField
          value={discount}
          real={realDiscount(
            { ...found, tier, cinema: tier === 'enterprise' ? cinema : null },
            plans,
          )}
          error={errors.discount}
          onChange={setDiscount}
        />
      )}
      <LimitFields draft={draft} errors={errors.limits} onChange={setDraft} />
      <FormError message={add.error ? errorMessage(add.error) : undefined} />
      <LoadingButton type="submit" loading={add.isPending}>
        Add plan
      </LoadingButton>
    </form>
  );
}

export function AddPlan({ plans }: { plans: PlatformPlan[] }) {
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<PaystackPlan | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (isOpen) setFound(null);
        setOpen(isOpen);
      }}
    >
      <DialogTrigger render={<Button />}>
        <Plus />
        Add a plan
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add a plan</DialogTitle>
          <DialogDescription>
            {found
              ? 'The name and price come from Paystack. The rest is up to you.'
              : 'Create the plan in Paystack first, then paste its code here.'}
          </DialogDescription>
        </DialogHeader>
        {found ? (
          <DetailsStep
            found={found}
            plans={plans}
            onDone={() => setOpen(false)}
          />
        ) : (
          <CodeStep onFound={setFound} />
        )}
      </DialogContent>
    </Dialog>
  );
}
