import { Field } from '@/components/shared/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { discountText } from '@/lib/billing';
import {
  COUNTS,
  discountInput,
  FEATURES,
  type LimitsDraft,
  parseDiscount,
} from '@/lib/platform-plans';

export const DISCOUNT_ERROR = 'Enter a percentage, such as 15 or 12.5';

/** Brings the first wrong field into view, once its error shows. */
export const showFirstError = (form: HTMLFormElement) =>
  requestAnimationFrame(() =>
    form.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(),
  );

export function DiscountField({
  value,
  real,
  error,
  disabled,
  onChange,
}: {
  value: string;
  /** What paying yearly saves at today's prices, if there's a monthly plan to compare with. */
  real: number | null;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const typed = parseDiscount(value);
  const hint =
    real === null ? (
      'There’s no monthly plan on sale to compare it with. Leave it empty for no discount.'
    ) : real === 0 ? (
      'Paying yearly saves nothing at today’s prices. Leave it empty for no discount.'
    ) : typed === real ? (
      'This matches today’s prices.'
    ) : (
      <>
        At today’s prices, paying yearly saves {discountText(real)}.{' '}
        <button
          type="button"
          onClick={() => onChange(discountInput(real))}
          className="cursor-pointer rounded-sm font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Use {discountText(real)}
        </button>
      </>
    );

  return (
    <Field
      label="Discount shown, %"
      hint={disabled ? undefined : hint}
      error={error}
    >
      <Input
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        value={value}
        onChange={({ target }) => onChange(target.value)}
      />
    </Field>
  );
}

export function LimitFields({
  draft,
  plan,
  errors,
  disabled,
  onChange,
}: {
  draft: LimitsDraft;
  /** For a cinema's own limits: what its plan includes, shown where the two differ. */
  plan?: LimitsDraft;
  errors: Partial<Record<keyof LimitsDraft, string>>;
  disabled?: boolean;
  onChange: (draft: LimitsDraft) => void;
}) {
  return (
    <fieldset disabled={disabled} className="grid gap-4">
      <legend className="mb-3 text-base font-semibold">What it includes</legend>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {COUNTS.map(({ key, label }) => (
          <Field
            key={key}
            label={label}
            error={errors[key]}
            hint={
              plan && draft[key] !== plan[key]
                ? `The plan has ${Number(plan[key]).toLocaleString('en')}`
                : undefined
            }
          >
            <Input
              inputMode="numeric"
              autoComplete="off"
              disabled={disabled}
              value={draft[key]}
              onChange={({ target }) =>
                onChange({ ...draft, [key]: target.value })
              }
            />
          </Field>
        ))}
      </div>
      <div className="grid gap-3">
        {FEATURES.map(({ key, label }) => (
          <label
            key={key}
            className="flex items-center justify-between gap-4 font-semibold"
          >
            <span>
              {label}
              {plan && draft[key] !== plan[key] && (
                <span className="block text-sm font-normal text-muted-foreground">
                  {plan[key] ? 'On' : 'Off'} in the plan
                </span>
              )}
            </span>
            <Switch
              disabled={disabled}
              checked={draft[key]}
              onCheckedChange={(isOn) => onChange({ ...draft, [key]: isOn })}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
