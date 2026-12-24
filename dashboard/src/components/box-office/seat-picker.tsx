'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { posterPalette } from '@/components/movies/poster';
import {
  LABEL,
  ScreenLight,
  SEAT_NAMES,
  SeatShape,
  SETTLED_MS,
  TOP,
} from '@/components/screens/seat-canvas';
import { waveAt, waveStep } from '@/components/screens/seat-map';
import { formatMoney } from '@/lib/money';
import type { Cell } from '@/lib/seat-grid';
import { type PickableSeat, pickSeat, seatName } from '@/lib/seat-picking';
import type { Currency, ShowtimeSeats } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Room for a fingertip. */
const MIN_CELL_PX = 30;
const MAX_CELL_PX = 44;
const BUBBLE = { width: 6.4, height: 1.7 };

const MOVES: Record<string, [row: number, column: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** Refetched seats keep their identity, so only the ones that change are drawn again. */
const PickerSeat = memo(function PickerSeat({
  seat,
  isPicked,
  step,
}: {
  seat: PickableSeat;
  isPicked: boolean;
  /** From `waveStep`. */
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
          <g className="seat" style={waveAt(step, gridRow, gridColumn)}>
            <SeatShape type={type} />
          </g>
        </g>
      )}
    </g>
  );
});

/** Says which seats a tap would pick, above them, before anyone commits. */
function Offer({
  seats,
  currency,
  width,
}: {
  seats: PickableSeat[];
  currency: Currency;
  width: number;
}) {
  const [first] = seats;
  const center =
    LABEL +
    seats.reduce((sum, { gridColumn }) => sum + gridColumn + 0.5, 0) /
      seats.length;
  const x = Math.min(
    width - BUBBLE.width - 0.1,
    Math.max(0.1, center - BUBBLE.width / 2),
  );
  const y = TOP + first.gridRow - BUBBLE.height - 0.3;

  return (
    <g className="pointer-events-none">
      {seats.map(({ id, gridRow, gridColumn }) => (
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
        />
      ))}
      <rect x={x} y={y} {...BUBBLE} rx={0.4} fill="var(--foreground)" />
      <text
        x={x + BUBBLE.width / 2}
        y={y + 0.72}
        textAnchor="middle"
        fontSize={0.58}
        fontWeight={700}
        fill="var(--background)"
      >
        {seats.length === 1
          ? `Seat ${seatName(first)}`
          : `Row ${first.rowLabel}, ${seats.length} seats`}
      </text>
      <text
        x={x + BUBBLE.width / 2}
        y={y + 1.36}
        textAnchor="middle"
        fontSize={0.52}
        fill="var(--background)"
      >
        {formatMoney(
          seats.reduce((sum, { price }) => sum + price, 0),
          currency,
        )}
      </text>
    </g>
  );
}

/** The room as the seat layout shows it, with faded seats taken. A tap seats the whole party. */
export function SeatPicker({
  layout,
  picked,
  party,
  movieTitle,
  currency,
  onPick,
}: {
  layout: ShowtimeSeats;
  picked: PickableSeat[];
  party: number;
  movieTitle: string;
  currency: Currency;
  onPick: (seats: PickableSeat[]) => void;
}) {
  const { rows, columns, seats } = layout;
  const width = columns + LABEL * 2;
  const height = rows + TOP + 0.6;
  const step = waveStep(rows, columns);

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

  // On a phone the room is wider than the screen, so bring the seats that matter into view.
  const middle = picked.length
    ? (picked[0].gridColumn + picked.at(-1)!.gridColumn + 1) / 2
    : columns / 2;
  useEffect(() => {
    const { scrollWidth, clientWidth } = frame.current!;
    frame.current!.scrollTo({
      left: ((LABEL + middle) / width) * scrollWidth - clientWidth / 2,
      behavior: 'smooth',
    });
  }, [middle, width]);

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
          ({ id }) => picked.length >= party || !pickedIds.has(id),
        )
      : [];

  return (
    <div ref={frame} className="overflow-x-auto">
      <svg
        ref={svg}
        viewBox={`0 0 ${width} ${height}`}
        style={{
          minWidth: width * MIN_CELL_PX,
          maxWidth: width * MAX_CELL_PX,
        }}
        role="application"
        aria-label="Seats. Use the arrow keys to move and Space to pick."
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
        <ScreenLight
          width={width}
          rows={rows}
          color={posterPalette(movieTitle).glow}
          strength={0.36}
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
        {offered.length > 0 && (
          <Offer seats={offered} currency={currency} width={width} />
        )}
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
