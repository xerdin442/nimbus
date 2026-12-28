import { cn } from '@/lib/utils';

export const CODE_LENGTH = 6;

/**
 * Six numbered places under one real input, so pasting, phone autofill and screen readers all treat
 * the code as a single field.
 */
export function CodeInput({
  value,
  onChange,
  className,
  ...props
}: Omit<React.ComponentProps<'input'>, 'value' | 'onChange'> & {
  value: string;
  onChange: (value: string) => void;
}) {
  const isWrong = Boolean(props['aria-invalid']);

  return (
    <div className={cn('group relative', className)}>
      <div aria-hidden className="grid grid-cols-6 gap-1.5 sm:gap-2">
        {Array.from({ length: CODE_LENGTH }, (_, index) => {
          const isNext = index === Math.min(value.length, CODE_LENGTH - 1);
          return (
            <span
              key={index}
              className={cn(
                'flex h-14 items-center justify-center rounded-lg border border-input text-2xl font-semibold tabular-nums transition-colors sm:h-16 sm:text-3xl',
                value[index] && 'border-foreground bg-secondary',
                isWrong && 'border-destructive',
                isNext &&
                  'group-focus-within:border-ring group-focus-within:ring-3 group-focus-within:ring-ring/50',
              )}
            >
              {value[index] && (
                <span className="animate-in duration-150 zoom-in-50">
                  {value[index]}
                </span>
              )}
            </span>
          );
        })}
      </div>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={value}
        onChange={(event) =>
          onChange(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))
        }
        // Typing always continues at the end, where the lit place is.
        onSelect={({ currentTarget }) => {
          const { length } = currentTarget.value;
          if (currentTarget.selectionStart !== length) {
            currentTarget.setSelectionRange(length, length);
          }
        }}
        // 16px or more, or iPhones zoom in.
        className="absolute inset-0 size-full cursor-text text-base text-transparent caret-transparent opacity-0 outline-none"
        {...props}
      />
    </div>
  );
}
