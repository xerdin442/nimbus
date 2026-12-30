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
import { customOnly } from '@/lib/platform-cinemas';
import { draftOf, parseLimits } from '@/lib/platform-plans';
import type { PlanEntitlements, PlatformCinemaView } from '@/lib/types';
import { LimitFields, showFirstError } from './plan-fields';

const REASON_MIN = 3;
const REASON_MAX = 200;

function LimitsForm({
  cinema: { id, name, planLimits, customLimits },
  limits,
  onDone,
}: {
  cinema: PlatformCinemaView;
  /** The plan's and its own together. */
  limits: PlanEntitlements;
  onDone: () => void;
}) {
  const plan = draftOf(planLimits);
  const [draft, setDraft] = useState(() => draftOf(limits));
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{
    limits: ReturnType<typeof parseLimits>['errors'];
    reason?: string;
    form?: string;
  }>({ limits: {} });
  const save = usePlatformChange(platformApi.setLimits, () => {
    toast.success(`${name}’s limits saved`);
    onDone();
  });

  const submit = () => {
    const parsed = parseLimits(draft);
    const isReasonMissing = reason.trim().length < REASON_MIN;
    const isSame =
      parsed.limits !== null &&
      Object.keys(customOnly(parsed.limits, limits)).length === 0;
    setErrors({
      limits: parsed.errors,
      reason:
        isReasonMissing && !isSame ? 'Say why, for the next admin' : undefined,
      form: isSame ? 'Change a limit first.' : undefined,
    });
    if (!parsed.limits || isSame || isReasonMissing) return;
    save.mutate({
      id,
      limits: customOnly(parsed.limits, planLimits),
      reason: reason.trim(),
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
      <LimitFields
        draft={draft}
        plan={plan}
        errors={errors.limits}
        onChange={setDraft}
      />
      {customLimits.length > 0 && (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => setDraft(plan)}
        >
          Go back to the plan’s limits
        </Button>
      )}
      <Field label="Reason" hint="Only admins see this." error={errors.reason}>
        <Input
          autoComplete="off"
          maxLength={REASON_MAX}
          value={reason}
          onChange={({ target }) => setReason(target.value)}
        />
      </Field>
      <FormError
        message={save.error ? errorMessage(save.error) : errors.form}
      />
      <LoadingButton type="submit" loading={save.isPending}>
        Save limits
      </LoadingButton>
    </form>
  );
}

export function ChangeLimits({
  cinema,
  limits,
}: {
  cinema: PlatformCinemaView;
  limits: PlanEntitlements;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        Change limits
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{cinema.name}’s limits</DialogTitle>
          <DialogDescription>
            These stay in place even if they change plans. A limit below what
            they already have removes nothing, but they can’t add more.
          </DialogDescription>
        </DialogHeader>
        <LimitsForm
          cinema={cinema}
          limits={limits}
          onDone={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
