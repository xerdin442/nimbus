/** A radio button or checkbox with room to say what it does. */
export function Choice({
  type,
  name,
  label,
  hint,
  checked,
  onChange,
}: {
  type: 'radio' | 'checkbox';
  name?: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-input px-3.5 py-2.5 transition-colors hover:bg-secondary has-checked:border-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
      <input
        type={type}
        name={name}
        className="mt-0.5 size-4 shrink-0 accent-foreground outline-none"
        checked={checked}
        onChange={onChange}
      />
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}
