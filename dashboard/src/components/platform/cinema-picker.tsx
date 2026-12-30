'use client';

import { Combobox } from '@base-ui/react/combobox';
import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { usePlatformCinemas } from '@/hooks/use-platform';
import { errorMessage } from '@/lib/errors';
import type { PlatformCinemaSummary } from '@/lib/types';

const TYPING_MS = 250;

/** Finds a cinema by typing part of its name. Goes inside a Field, which labels it. */
export function CinemaPicker({
  value,
  onChange,
  ...props
}: {
  value: PlatformCinemaSummary | null;
  onChange: (cinema: PlatformCinemaSummary | null) => void;
} & React.AriaAttributes & { id?: string }) {
  const [text, setText] = useState(value?.name ?? '');
  const [search, setSearch] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const { data, error, isPending } = usePlatformCinemas(search);

  return (
    <Combobox.Root
      items={data?.pages[0].data ?? []}
      // The API has already searched.
      filter={null}
      value={value}
      onValueChange={onChange}
      inputValue={text}
      onInputValueChange={setText}
      itemToStringLabel={({ name }: PlatformCinemaSummary) => name}
      isItemEqualToValue={(
        a: PlatformCinemaSummary,
        b: PlatformCinemaSummary,
      ) => a.id === b.id}
      autoHighlight
    >
      <Combobox.Input
        {...props}
        render={<Input placeholder="Search by name" />}
      />
      <Combobox.Portal>
        <Combobox.Positioner className="isolate z-50" sideOffset={4}>
          <Combobox.Popup className="max-h-(--available-height) w-(--anchor-width) overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10">
            <Combobox.Empty className="px-2.5 py-2 text-sm text-muted-foreground empty:hidden">
              {error
                ? errorMessage(error)
                : isPending
                  ? 'Searching'
                  : 'No cinema has this name'}
            </Combobox.Empty>
            <Combobox.List>
              {(cinema: PlatformCinemaSummary) => (
                <Combobox.Item
                  key={cinema.id}
                  value={cinema}
                  className="grid cursor-default rounded-md px-2.5 py-2 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  <span className="font-semibold">{cinema.name}</span>
                  <span className="text-muted-foreground">{cinema.slug}</span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
