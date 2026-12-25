import { CopyButton } from './copy-button';

/** Something to copy exactly, such as a key or an address. */
export function CopyValue({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex gap-2">
      <code className="min-w-0 flex-1 rounded-lg bg-secondary px-3 py-2.5 text-[0.8125rem] break-all select-all">
        {value}
      </code>
      <CopyButton value={value} label={label} />
    </div>
  );
}
