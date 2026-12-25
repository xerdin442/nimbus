'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { formatMoney } from '@/lib/money';
import { pickSeat, seatName } from '@/lib/seat-picking';
import type { Seat, SeatMap } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SEAT_NAMES, SeatShape } from './seat-shape';

/** One cell is one unit wide in the drawing. Rows are labelled at both sides, below the screen. */
const LABEL = 1.4;
const TOP = 3.7;
/** The middle of the screen. */
const SCREEN_MIDDLE = 1.6;
/** Faces sit in the upper half of most posters. */
const DEFAULT_FOCUS = 0.33;
/** Room for a fingertip. */
const MIN_CELL_PX = 30;
const MAX_CELL_PX = 46;
/** Past the end of the wave the seats come in with. After it, they answer without waiting. */
const SETTLED_MS = 1100;
const WAVE_MS = 600;
/** How far down a row counts, against across, so the wave leans a little. */
const LEAN = 0.4;

const MOVES: Record<string, [row: number, column: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

interface Cell {
  row: number;
  column: number;
}

/** Refetched seats keep their identity, so only the ones that change are drawn again. */
const PickerSeat = memo(function PickerSeat({
  seat,
  isPicked,
  step,
}: {
  seat: Seat;
  isPicked: boolean;
  /** The wait between neighbouring seats. */
  step: number;
}) {
  const { gridRow, gridColumn, type, available } = seat;
  return (
    <g transform={`translate(${LABEL + gridColumn} ${TOP + gridRow})`}>
      {isPicked ? (
        <g className="seat seat-picked">
          <rect
            x={0.04}
            y={0.04}
            width={0.92}
            height={0.92}
            rx={0.26}
            fill="var(--foreground)"
          />
          <path
            d="M0.29 0.52 L0.44 0.67 L0.72 0.35"
            fill="none"
            stroke="var(--card)"
            strokeWidth={0.12}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ) : (
        <g opacity={available ? 1 : 0.2} className="transition-opacity">
          <g
            className="seat"
            style={
              {
                '--wave': `${Math.round((gridColumn + gridRow * LEAN) * step)}ms`,
              } as React.CSSProperties
            }
          >
            <SeatShape type={type} />
          </g>
        </g>
      )}
    </g>
  );
});

/** The cinema screen, curved and showing the film. */
function Screen({
  width,
  posterUrl,
  posterFocus = DEFAULT_FOCUS,
}: {
  width: number;
  posterUrl?: string;
  posterFocus?: number;
}) {
  const [left, right] = [width * 0.12, width * 0.88];
  const posterHeight = (right - left) * 1.5;
  return (
    <>
      <clipPath id="screen">
        <path
          d={`M${left} 0.9 Q${width / 2} 0.1 ${right} 0.9 L${right - 0.6} 3 Q${width / 2} 2.4 ${left + 0.6} 3 Z`}
        />
      </clipPath>
      <g clipPath="url(#screen)" className="film-on">
        <rect width={width} height={3} fill="var(--color-night)" />
        {posterUrl && (
          <image
            href={posterUrl}
            x={left}
            y={SCREEN_MIDDLE - posterFocus * posterHeight}
            width={right - left}
            height={posterHeight}
            preserveAspectRatio="xMidYMid slice"
          />
        )}
      </g>
    </>
  );
}

/** Rings the seats a tap would pick, before anyone commits. */
function Offer({ seats }: { seats: Seat[] }) {
  return seats.map(({ id, gridRow, gridColumn }) => (
    <rect
      key={id}
      x={LABEL + gridColumn}
      y={TOP + gridRow}
      width={1}
      height={1}
      rx={0.28}
      fill="none"
      stroke="var(--foreground)"
      strokeWidth={0.11}
      className="pointer-events-none"
    />
  ));
}

/** The room, with faded seats taken. A tap seats the whole party. */
export function SeatPicker({
  layout,
  picked,
  party,
  posterUrl,
  posterFocus,
  onPick,
}: {
  layout: SeatMap;
  picked: Seat[];
  party: number;
  posterUrl: string | null;
  posterFocus?: number;
  onPick: (seats: Seat[]) => void;
}) {
  const { rows, columns, seats, currency } = layout;
  const width = columns + LABEL * 2;
  const height = rows + TOP + 0.3;
  const step = WAVE_MS / (columns + rows * LEAN);

  const frame = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [cursor, setCursor] = useState<Cell>({ row: 0, column: 0 });
  const [showCursor, setShowCursor] = useState(false);
  const [hover, setHover] = useState<Cell | null>(null);
  const [isArriving, setIsArriving] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setIsArriving(false), SETTLED_MS);
    return () => clearTimeout(timer);
  }, []);

  // A room wider than the phone starts at its middle.
  useEffect(() => {
    const { scrollWidth, clientWidth } = frame.current!;
    frame.current!.scrollLeft = (scrollWidth - clientWidth) / 2;
  }, []);

  const byCell = useMemo(
    () =>
      new Map(
        seats.map((seat) => [`${seat.gridRow}:${seat.gridColumn}`, seat]),
      ),
    [seats],
  );
  const rowNames = useMemo(
    () => new Map(seats.map(({ gridRow, rowLabel }) => [gridRow, rowLabel])),
    [seats],
  );
  const pickedIds = new Set(picked.map(({ id }) => id));
  const seatAt = ({ row, column }: Cell) => byCell.get(`${row}:${column}`);

  const cellAt = (event: React.PointerEvent | React.MouseEvent): Cell => {
    const box = svg.current!.getBoundingClientRect();
    return {
      row: Math.floor(((event.clientY - box.top) / box.height) * height - TOP),
      column: Math.floor(
        ((event.clientX - box.left) / box.width) * width - LABEL,
      ),
    };
  };
  const pick = (cell: Cell) => {
    const seat = seatAt(cell);
    if (seat?.available) onPick(pickSeat(seats, picked, seat, party));
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const move = MOVES[event.key];
    if (move) {
      event.preventDefault();
      setShowCursor(true);
      setHover(null);
      setCursor(({ row, column }) => ({
        row: Math.min(rows - 1, Math.max(0, row + move[0])),
        column: Math.min(columns - 1, Math.max(0, column + move[1])),
      }));
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      pick(cursor);
    }
  };

  const describe = (cell: Cell) => {
    const seat = seatAt(cell);
    if (!seat) return 'Aisle';
    const state = pickedIds.has(seat.id)
      ? 'picked'
      : seat.available
        ? 'free'
        : 'taken';
    return `${seatName(seat)}, ${SEAT_NAMES[seat.type]}, ${formatMoney(seat.price, currency)}, ${state}`;
  };

  const pointed = hover ?? (showCursor ? cursor : null);
  const target = pointed && seatAt(pointed);
  const offered =
    target?.available && !pickedIds.has(target.id)
      ? pickSeat(seats, picked, target, party).filter(
          ({ id }) => !pickedIds.has(id),
        )
      : [];

  return (
    <div ref={frame} className="no-scrollbar overflow-x-auto">
      <svg
        ref={svg}
        viewBox={`0 0 ${width} ${height}`}
        style={{
          minWidth: Math.min(columns, 60) * MIN_CELL_PX,
          maxWidth: width * MAX_CELL_PX,
        }}
        role="application"
        aria-label="Seats, with the screen at the top. Use the arrow keys to move and Space to pick."
        tabIndex={0}
        className={cn(
          'mx-auto block w-full rounded-lg outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50',
          target?.available && 'cursor-pointer',
          isArriving && 'seat-wave',
        )}
        onPointerMove={(event) => {
          if (event.pointerType === 'touch') return;
          const cell = cellAt(event);
          if (cell.row !== hover?.row || cell.column !== hover.column) {
            setHover(cell);
          }
        }}
        onPointerLeave={() => setHover(null)}
        onClick={(event) => {
          const cell = cellAt(event);
          setShowCursor(false);
          if (seatAt(cell)) setCursor(cell);
          pick(cell);
        }}
        onKeyDown={onKeyDown}
        onFocus={(event) =>
          setShowCursor(event.currentTarget.matches(':focus-visible'))
        }
        onBlur={() => setShowCursor(false)}
      >
        <Screen
          width={width}
          posterUrl={posterUrl ?? undefined}
          posterFocus={posterFocus}
        />
        {seats.map((seat) => (
          <PickerSeat
            key={seat.id}
            seat={seat}
            isPicked={pickedIds.has(seat.id)}
            step={step}
          />
        ))}
        {[...rowNames].map(([row, label]) =>
          [LABEL / 2, width - LABEL / 2].map((x) => (
            <text
              key={`${row}:${x}`}
              x={x}
              y={TOP + row + 0.66}
              textAnchor="middle"
              fontSize={0.46}
              fontWeight={600}
              className="fill-muted-foreground"
            >
              {label}
            </text>
          )),
        )}
        <Offer seats={offered} />
        {showCursor && !hover && (
          <rect
            x={LABEL + cursor.column - 0.06}
            y={TOP + cursor.row - 0.06}
            width={1.12}
            height={1.12}
            rx={0.3}
            fill="none"
            stroke="var(--ring)"
            strokeWidth={0.12}
            className="pointer-events-none"
          />
        )}
      </svg>
      <p aria-live="polite" className="sr-only">
        {showCursor && describe(cursor)}
      </p>
    </div>
  );
}
