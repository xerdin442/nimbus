'use client';

import { useState } from 'react';
import { toast } from 'sonner';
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
import { errorMessage } from '@/lib/errors';
import { platformApi } from '@/lib/platform-api';
import {
  discountInput,
  draftOf,
  parseDiscount,
  parseLimits,
  realDiscount,
  subscribedText,
} from '@/lib/platform-plans';
import type { PlanChanges, PlatformPlan } from '@/lib/types';
import {
  DISCOUNT_ERROR,
  DiscountField,
  LimitFields,
  showFirstError,
} from './plan-fields';

function EditForm({
  plan,
  plans,
  canEdit,
  isReadOnly,
  onDone,
}: {
  plan: PlatformPlan;
  plans: PlatformPlan[];
  canEdit: boolean;
  isReadOnly: boolean;
  onDone: () => void;
}) {
  const isLocked = !canEdit || plan.subscribers > 0;
  const [code, setCode] = useState(plan.planCode ?? '');
  const [discount, setDiscount] = useState(discountInput(plan.discount));
  const [draft, setDraft] = useState(() => draftOf(plan.entitlements));
  const [errors, setErrors] = useState<{
    code?: string;
    discount?: string;
    limits: ReturnType<typeof parseLimits>['errors'];
  }>({ limits: {} });
  const save = usePlatformChange(platformApi.changePlan, ({ name }) => {
    toast.success(`${name} saved`);
    onDone();
  });

  const submit = () => {
    const planCode = code.trim();
    const share = parseDiscount(discount);
    const parsed = parseLimits(draft);
    const isCodeWrong =
      planCode !== (plan.planCode ?? '') && !/^PLN_\w+$/.test(planCode);
    setErrors({
      code: isCodeWrong ? 'Plan codes start with PLN_' : undefined,
      discount: share === undefined ? DISCOUNT_ERROR : undefined,
      limits: parsed.errors,
    });
    if (isCodeWrong || share === undefined || !parsed.limits) return;

    const changes: PlanChanges = {
      ...(plan.interval === 'annually' && { discount: share }),
      ...(!isLocked && {
        entitlements: parsed.limits,
        ...(planCode && { planCode }),
      }),
    };
    save.mutate({ id: plan.id, ...changes });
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
      {canEdit && isLocked && (
        <p className="rounded-lg bg-secondary p-4">
          {subscribedText(plan.subscribers)} to this plan, so its code and
          limits are locked. To change them, add a new plan and retire this one.
        </p>
      )}
      {plan.interval === 'annually' && (
        <DiscountField
          value={discount}
          real={realDiscount(plan, plans)}
          error={errors.discount}
          disabled={isReadOnly}
          onChange={setDiscount}
        />
      )}
      <Field
        label="Paystack code"
        hint={
          isLocked
            ? undefined
            : 'The name and price change to match the new code.'
        }
        error={errors.code}
      >
        <Input
          autoComplete="off"
          spellCheck={false}
          placeholder="PLN_"
          disabled={isLocked}
          value={code}
          onChange={({ target }) => setCode(target.value)}
        />
      </Field>
      <LimitFields
        draft={draft}
        errors={errors.limits}
        disabled={isLocked}
        onChange={setDraft}
      />
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      {!isReadOnly && (
        <LoadingButton type="submit" loading={save.isPending}>
          Save changes
        </LoadingButton>
      )}
    </form>
  );
}

export function EditPlan({
  plan,
  plans,
  canEdit,
}: {
  plan: PlatformPlan;
  plans: PlatformPlan[];
  /** Other admins only look. */
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Only a yearly plan's discount can change once it's locked.
  const isReadOnly =
    !canEdit || (plan.subscribers > 0 && plan.interval === 'monthly');
  const verb = isReadOnly ? 'View' : 'Edit';

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label={`${verb} ${plan.name}`}
          />
        }
      >
        {verb}
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{plan.name}</DialogTitle>
          <DialogDescription>
            {canEdit
              ? 'Prices are changed in Paystack, not here.'
              : 'Only the super admin can change plans.'}
          </DialogDescription>
        </DialogHeader>
        <EditForm
          plan={plan}
          plans={plans}
          canEdit={canEdit}
          isReadOnly={isReadOnly}
          onDone={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
