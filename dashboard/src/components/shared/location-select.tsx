import { NativeSelect } from '@/components/ui/native-select';
import type { Location } from '@/lib/types';

/** Switches a whole page to another location. */
export function LocationSelect({
  locations,
  value,
  onChange,
}: {
  locations: Location[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <NativeSelect
      aria-label="Location"
      className="h-10 text-sm font-semibold"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {locations.map(({ id, name, archivedAt }) => (
        <option key={id} value={id}>
          {name}
          {archivedAt && ' (archived)'}
        </option>
      ))}
    </NativeSelect>
  );
}
