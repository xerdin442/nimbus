'use client';

import { memo, useEffect, useRef, useState } from 'react';
import {
  type Cell,
  cellsBetween,
  rowLabels,
  type SeatGrid,
  seatNumber,
} from '@/lib/seat-grid';
import type { SeatType } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SEAT_FILL, waveAt, waveStep } from './seat-map';

/** One cell is one unit wide in the drawing. Rows are labelled at both sides, below the screen. */
export const LABEL = 1.4;
export const TOP = 3;
const MIN_CELL_PX = 24;
const MAX_CELL_PX = 40;
/** Past the end of the first wave. After it, painted seats pop in without waiting. */
export const SETTLED_MS = 1100;

export const SEAT_NAMES: Record<SeatType, string> = {
  standard: 'Standard',
  vip: 'VIP',
  couple: 'Couple',
  wheelchair: 'Wheelchair space',
};

/** A seat from above. Each type has its own shape, so colour isn't the only difference. */
export function SeatShape({ type }: { type: SeatType }) {
  const fill = SEAT_FILL[type];
  if (type === 'wheelchair') {
    return (
      <>
        <circle cx={0.5} cy={0.5} r={0.4} fill={fill} />
        <circle
          cx={0.5}
          cy={0.55}
          r={0.17}
          fill="none"
          stroke="var(--card)"
          strokeWidth={0.07}
        />
        <circle cx={0.5} cy={0.27} r={0.06} fill="var(--card)" />
      </>
    );
  }
  return (
    <>
      <rect
        x={type === 'couple' ? 0.02 : 0.1}
        y={0.1}
        width={type === 'couple' ? 0.96 : 0.8}
        height={0.8}
        rx={0.22}
        fill={fill}
      />
      {/* The back of the seat, on the side away from the screen. */}
      <path
        d="M0.24 0.72 H0.76"
        stroke="var(--card)"
        strokeWidth={0.07}
        strokeLinecap="round"
      />
      {type === 'vip' && (
        <path
          d="M0.5 0.2 L0.57 0.36 L0.74 0.37 L0.61 0.48 L0.65 0.64 L0.5 0.55 L0.35 0.64 L0.39 0.48 L0.26 0.37 L0.43 0.36 Z"
          fill="#0d2b2f"
        />
      )}
      {type === 'couple' && (
        <path
          d="M0.5 0.58 L0.33 0.42 A0.1 0.1 0 0 1 0.5 0.3 A0.1 0.1 0 0 1 0.67 0.42 Z"
          fill="#ffffff"
        />
      )}
    </>
  );
}

/** The cinema screen, and its light falling on the front rows. */
export function ScreenLight({
  width,
  rows,
  color = 'var(--foreground)',
  strength = 0.22,
}: {
  width: number;
  rows: number;
  color?: string;
  strength?: number;
}) {
  const edge = `M${width * 0.16} 1 Q${width / 2} 0.1 ${width * 0.84} 1`;
  return (
    <>
      <defs>
        <linearGradient id="screen-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={strength} />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d={`${edge} L${width * 0.93} ${TOP + Math.min(rows, 4)} H${width * 0.07} Z`}
        fill="url(#screen-light)"
        className="screen-light"
      />
      <path
        d={edge}
        fill="none"
        stroke="var(--foreground)"
        strokeWidth={0.16}
        strokeLinecap="round"
      />
    </>
  );
}

/** Redrawn only when its own row changes, which keeps painting smooth on a 50 by 60 grid. */
const Row = memo(function Row({
  cells,
  row,
  step,
  editable,
}: {
  cells: SeatGrid[number];
  row: number;
  /** From `waveStep`. */
  step: number;
  editable: boolean;
}) {
  return (
    <g transform={`translate(${LABEL} ${TOP + row})`}>
      {cells.map((type, column) => (
        <g key={column} transform={`translate(${column} 0)`}>
          {type ? (
            // The key starts the animation again when the seat changes type.
            <g key={type} className="seat" style={waveAt(step, row, column)}>
              <SeatShape type={type} />
            </g>
          ) : (
            editable && (
              <circle
                cx={0.5}
                cy={0.5}
                r={0.06}
                fill="var(--input)"
                className="seat-gap"
                style={waveAt(step, row, column)}
              />
            )
          )}
        </g>
      ))}
    </g>
  );
});

interface SeatCanvasProps {
  grid: SeatGrid;
  skipped: string[];
  /** Omitted when the layout can only be looked at. */
  onPaint?: (cells: Cell[], erase: boolean, continues: boolean) => void;
  tool?: SeatType | null;
}

export function SeatCanvas({ grid, skipped, onPaint, tool }: SeatCanvasProps) {
  const rows = grid.length;
  const columns = grid[0].length;
  const width = columns + LABEL * 2;
  const height = rows + TOP + 0.6;

  const svg = useRef<SVGSVGElement>(null);
  const stroke = useRef<{ last: Cell; erase: boolean } | null>(null);
  const isTouch = useRef(false);
  const [cursor, setCursor] = useState<Cell>({ row: 0, column: 0 });
  const [showCursor, setShowCursor] = useState(false);
  /** The cell under the mouse. The preview goes once that cell has been painted. */
  const [hover, setHover] = useState<(Cell & { preview: boolean }) | null>(
    null,
  );
  const [isArriving, setIsArriving] = useState(true);
  const labels = rowLabels(grid, skipped);
  const step = waveStep(rows, columns);

  useEffect(() => {
    const timer = setTimeout(() => setIsArriving(false), SETTLED_MS);
    return () => clearTimeout(timer);
  }, []);

  const cellAt = (event: React.PointerEvent | React.MouseEvent): Cell => {
    const box = svg.current!.getBoundingClientRect();
    return {
      row: Math.floor(((event.clientY - box.top) / box.height) * height - TOP),
      column: Math.floor(
        ((event.clientX - box.left) / box.width) * width - LABEL,
      ),
    };
  };
  const isInside = ({ row, column }: Cell) =>
    row >= 0 && row < rows && column >= 0 && column < columns;
  /** Using a tool on a seat it already made takes the seat away. */
  const erases = ({ row, column }: Cell) => grid[row][column] === tool;

  const describe = ({ row, column }: Cell) => {
    const type = grid[row]?.[column];
    return type
      ? `${labels[row]}${seatNumber(grid[row], column)}, ${SEAT_NAMES[type]}`
      : `Row ${row + 1}, column ${column + 1}, empty`;
  };

  // A finger drag scrolls the page or the grid, so touch paints one tap at a time.
  const onPointerDown = (event: React.PointerEvent) => {
    isTouch.current = event.pointerType === 'touch';
    if (!onPaint || event.button !== 0 || isTouch.current) return;
    const cell = cellAt(event);
    if (!isInside(cell)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const erase = erases(cell);
    stroke.current = { last: cell, erase };
    setCursor(cell);
    setHover({ ...cell, preview: false });
    onPaint([cell], erase, false);
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (!onPaint || event.pointerType === 'touch') return;
    const cell = cellAt(event);
    if (!isInside(cell)) setHover(null);
    else if (cell.row !== hover?.row || cell.column !== hover.column) {
      setHover({ ...cell, preview: !stroke.current });
    }
    if (!stroke.current) return;
    const { last, erase } = stroke.current;
    if (cell.row === last.row && cell.column === last.column) return;
    stroke.current.last = cell;
    onPaint(cellsBetween(last, cell), erase, true);
  };
  const endStroke = () => {
    stroke.current = null;
  };
  const onClick = (event: React.MouseEvent) => {
    if (!isTouch.current) return;
    const cell = cellAt(event);
    if (isInside(cell)) onPaint?.([cell], erases(cell), false);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }[event.key];
    if (step) {
      event.preventDefault();
      setShowCursor(true);
      setHover(null);
      setCursor(({ row, column }) => ({
        row: Math.min(rows - 1, Math.max(0, row + step[0])),
        column: Math.min(columns - 1, Math.max(0, column + step[1])),
      }));
    } else if (
      (event.key === ' ' || event.key === 'Enter') &&
      isInside(cursor)
    ) {
      event.preventDefault();
      onPaint?.([cursor], erases(cursor), false);
    }
  };

  const marked = hover ?? (showCursor && isInside(cursor) ? cursor : null);

  /** Fills a whole row or column with the tool, or clears it when it is already full of it. */
  const paintLine = (cells: Cell[]) =>
    onPaint?.(cells, cells.every(erases), false);

  return (
    <div className="overflow-x-auto rounded-xl bg-card p-3 sm:p-6">
      <svg
        ref={svg}
        viewBox={`0 0 ${width} ${height}`}
        style={{
          minWidth: width * MIN_CELL_PX,
          maxWidth: width * MAX_CELL_PX,
        }}
        role="application"
        aria-label={
          onPaint
            ? 'Seat layout. Use the arrow keys to move and Space to paint.'
            : 'Seat layout. Use the arrow keys to look around.'
        }
        tabIndex={0}
        className={cn(
          'mx-auto block w-full rounded-lg outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50',
          onPaint && 'cursor-crosshair',
          isArriving && 'seat-wave',
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
        onPointerLeave={() => setHover(null)}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onFocus={(event) =>
          setShowCursor(event.currentTarget.matches(':focus-visible'))
        }
        onBlur={() => setShowCursor(false)}
      >
        <ScreenLight width={width} rows={rows} />

        {onPaint &&
          grid[0].map((_, column) => (
            <g
              key={column}
              className="group cursor-pointer"
              onClick={() => paintLine(grid.map((_, row) => ({ row, column })))}
            >
              <title>{`Paint column ${column + 1}`}</title>
              <rect
                x={LABEL + column}
                y={TOP - 0.9}
                width={1}
                height={0.9}
                fill="transparent"
              />
              <path
                d={`M${LABEL + column + 0.32} ${TOP - 0.55} h0.36 l-0.18 0.24 Z`}
                className="fill-input group-hover:fill-foreground"
              />
            </g>
          ))}

        {grid.map((cells, row) => (
          <Row
            key={row}
            cells={cells}
            row={row}
            step={step}
            editable={Boolean(onPaint)}
          />
        ))}

        {grid.map((_, row) =>
          [LABEL / 2, width - LABEL / 2].map((x, side) => (
            <g
              key={`${row}:${side}`}
              className={cn(onPaint && 'group cursor-pointer')}
              onClick={() =>
                paintLine(grid[row].map((_, column) => ({ row, column })))
              }
            >
              {onPaint && (
                <title>{`Paint row ${labels[row] ?? row + 1}`}</title>
              )}
              <rect
                x={x - LABEL / 2}
                y={TOP + row}
                width={LABEL}
                height={1}
                fill="transparent"
              />
              <text
                x={x}
                y={TOP + row + 0.66}
                textAnchor="middle"
                fontSize={0.46}
                fontWeight={600}
                className="fill-muted-foreground group-hover:fill-foreground"
              >
                {labels[row] ?? '–'}
              </text>
            </g>
          )),
        )}

        {marked && (
          <g
            style={{
              transform: `translate(${LABEL + marked.column}px, ${TOP + marked.row}px)`,
            }}
            className="pointer-events-none transition-transform duration-100 ease-out"
          >
            {hover?.preview && tool && !erases(hover) && (
              <g opacity={0.7}>
                <SeatShape type={tool} />
              </g>
            )}
            <rect
              width={1}
              height={1}
              rx={0.24}
              fill="none"
              stroke="var(--foreground)"
              strokeWidth={0.1}
            />
          </g>
        )}
      </svg>
      <p aria-live="polite" className="sr-only">
        {showCursor && describe(cursor)}
      </p>
    </div>
  );
}
