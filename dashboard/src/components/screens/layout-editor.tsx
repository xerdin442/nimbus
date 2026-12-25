'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eraser, Redo2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { IconButton } from '@/components/shared/icon-button';
import { Field } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Input } from '@/components/ui/input';
import { useLayoutEditor } from '@/hooks/use-layout-editor';
import { useLeaveGuard } from '@/hooks/use-leave-guard';
import { layoutKey } from '@/hooks/use-locations';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import {
  countSeats,
  DEFAULT_SKIPPED_LETTERS,
  gridFromLayout,
  gridFromTemplate,
  inferSkippedLetters,
  MAX_COLUMNS,
  MAX_ROWS,
  paintCells,
  parseLetters,
  resizeGrid,
  rowLabels,
  type SeatGrid,
  seatsFromGrid,
  TEMPLATES,
} from '@/lib/seat-grid';
import { SEAT_TYPES, type SeatLayout, type SeatType } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SEAT_NAMES, SeatCanvas, SeatShape } from './seat-canvas';
import { waveAt, waveStep } from './seat-map';

type Tool = SeatType | null;
const TOOLS: Tool[] = [...SEAT_TYPES, null];

function Toolbox({
  tool,
  counts,
  onPick,
}: {
  tool: Tool;
  counts: Record<SeatType, number>;
  onPick: (tool: Tool) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Paint with</legend>
      <div className="flex flex-wrap gap-2 xl:grid">
        {TOOLS.map((type, index) => (
          <label
            key={type ?? 'aisle'}
            className={cn(
              'seat-tool flex h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-sm font-semibold has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
              type === tool
                ? 'border-foreground bg-secondary'
                : 'hover:bg-secondary',
            )}
          >
            <input
              type="radio"
              name="tool"
              checked={type === tool}
              onChange={() => onPick(type)}
              className="sr-only"
            />
            {type ? (
              <svg viewBox="0 0 1 1" aria-hidden className="size-6 shrink-0">
                <SeatShape type={type} />
              </svg>
            ) : (
              <Eraser aria-hidden className="mx-0.5 size-5 shrink-0" />
            )}
            {type ? SEAT_NAMES[type] : 'Aisle or gap'}
            <span className="ml-auto pl-1 font-normal text-muted-foreground tabular-nums">
              {type ? counts[type] : ''}
              <kbd className="ml-3 font-sans text-xs max-xl:hidden">
                {index + 1}
              </kbd>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Commits on blur or Enter, so typing 12 doesn't first shrink the grid to 1. */
function SizeInput({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const commit = (input: HTMLInputElement) => {
    const typed = Math.round(Number(input.value));
    const next = typed ? Math.min(max, Math.max(1, typed)) : value;
    input.value = String(next);
    if (next !== value) onChange(next);
  };

  return (
    <Field label={label}>
      <Input
        key={value}
        type="number"
        min={1}
        max={max}
        defaultValue={value}
        onBlur={(event) => commit(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit(event.currentTarget);
        }}
      />
    </Field>
  );
}

function TemplatePicker({ onPick }: { onPick: (grid: SeatGrid) => void }) {
  return (
    <section className="grid gap-5">
      <div>
        <h2 className="text-xl font-semibold">Start from a shape</h2>
        <p className="mt-1 text-muted-foreground">
          Pick the closest one. You can change every seat and the size after.
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-3">
        {TEMPLATES.map((template) => {
          const grid = gridFromTemplate(template);
          const step = waveStep(template.rows, template.columns);
          return (
            <li key={template.name}>
              <button
                type="button"
                onClick={() => onPick(grid)}
                className="seat-hop grid w-full cursor-pointer gap-4 rounded-xl bg-card p-5 text-left outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <svg
                  viewBox={`0 0 ${template.columns} ${template.rows}`}
                  aria-hidden
                  className="seat-wave h-36 w-full overflow-visible"
                >
                  {seatsFromGrid(grid).map(({ row, column, type }) => (
                    <g
                      key={`${row}:${column}`}
                      transform={`translate(${column} ${row})`}
                    >
                      <g className="seat" style={waveAt(step, row, column)}>
                        <SeatShape type={type} />
                      </g>
                    </g>
                  ))}
                </svg>
                <span className="flex justify-between gap-3">
                  <span className="font-semibold">{template.name}</span>
                  <span className="text-muted-foreground">
                    {seatsFromGrid(grid).length} seats
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Everything a save would keep, for spotting changes. */
const drawing = (grid: SeatGrid | null, skipped: string[]) =>
  JSON.stringify(grid && [grid, rowLabels(grid, skipped)]);

export function LayoutEditor({
  screenId,
  layout,
}: {
  screenId: string;
  layout: SeatLayout | null;
}) {
  const queryClient = useQueryClient();
  const saved = useMemo(
    () => ({
      grid: layout && gridFromLayout(layout),
      skipped: layout
        ? inferSkippedLetters(layout.seats.map(({ rowLabel }) => rowLabel))
        : DEFAULT_SKIPPED_LETTERS,
    }),
    [layout],
  );
  const { grid, change, undo, redo, canUndo, canRedo } = useLayoutEditor(
    saved.grid,
  );
  const [tool, setTool] = useState<Tool>('standard');
  const [letters, setLetters] = useState(() => saved.skipped.join(' '));

  const skipped = parseLetters(letters);
  // Skipped letters aren't stored, only the labels they lead to.
  const isDirty = drawing(grid, skipped) !== drawing(saved.grid, saved.skipped);
  useLeaveGuard(isDirty);

  const save = useMutation({
    mutationFn: (drawn: SeatGrid) =>
      api.screens.saveLayout(screenId, {
        rows: drawn.length,
        columns: drawn[0].length,
        seats: seatsFromGrid(drawn),
        skipRowLetters: skipped,
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(layoutKey(screenId), next);
      toast.success('Layout saved', { description: `${next.capacity} seats` });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      // Leave typing, and anything behind an open dialog, alone.
      if (
        target.closest('[role=dialog]') ||
        (target instanceof HTMLInputElement && target.type !== 'radio')
      ) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (!event.metaKey && !event.ctrlKey && !event.altKey) {
        const picked = TOOLS[Number(event.key) - 1];
        if (picked !== undefined) setTool(picked);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!grid)
    return <TemplatePicker onPick={(picked) => change(() => picked)} />;

  const counts = countSeats(grid);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const resize = (rows: number, columns: number) =>
    change((current) => current && resizeGrid(current, rows, columns));

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_15rem] xl:grid-rows-[auto_1fr]">
      <div className="grid min-w-0 gap-3 xl:col-start-1 xl:row-span-2 xl:row-start-1">
        <SeatCanvas
          grid={grid}
          skipped={skipped}
          tool={tool}
          onPaint={(cells, erase, continues) =>
            change(
              (current) =>
                current && paintCells(current, cells, erase ? null : tool),
              continues,
            )
          }
        />
        <p className="text-sm text-muted-foreground">
          Click or drag to paint, or tap on a touch screen. Paint over a seat
          with the same type to remove it. Click a row letter or a column arrow
          to paint the whole line.
        </p>
      </div>
      <div className="grid gap-6 max-xl:-order-1 xl:col-start-2">
        <div className="flex flex-wrap items-center gap-3 xl:grid xl:grid-cols-2">
          <p className="mr-auto xl:col-span-2" role="status">
            <span className="type-heading text-4xl tabular-nums">{total}</span>{' '}
            {total === 1 ? 'seat' : 'seats'}
            {isDirty && (
              <span className="text-muted-foreground">, not saved</span>
            )}
          </p>
          <IconButton
            variant="outline"
            size="default"
            disabled={!canUndo}
            onClick={undo}
            label="Undo"
          >
            <Undo2 />
          </IconButton>
          <IconButton
            variant="outline"
            size="default"
            disabled={!canRedo}
            onClick={redo}
            label="Redo"
          >
            <Redo2 />
          </IconButton>
          <LoadingButton
            className="xl:col-span-2"
            loading={save.isPending}
            disabled={!isDirty || total === 0}
            onClick={() => save.mutate(grid)}
          >
            Save layout
          </LoadingButton>
        </div>
        <Toolbox tool={tool} counts={counts} onPick={setTool} />
      </div>
      <div className="grid gap-6 xl:col-start-2">
        <div className="grid grid-cols-2 gap-3">
          <SizeInput
            label="Rows"
            value={grid.length}
            max={MAX_ROWS}
            onChange={(rows) => resize(rows, grid[0].length)}
          />
          <SizeInput
            label="Columns"
            value={grid[0].length}
            max={MAX_COLUMNS}
            onChange={(columns) => resize(grid.length, columns)}
          />
          <div className="col-span-2">
            <Field
              label="Row letters to skip"
              hint="I, O and Q are easy to misread on a ticket."
            >
              <Input
                value={letters}
                onChange={(event) => setLetters(event.target.value)}
                onBlur={() => setLetters(skipped.join(' '))}
              />
            </Field>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Showtimes you’ve already published keep the layout they have.
        </p>
      </div>
    </div>
  );
}
