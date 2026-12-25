'use client';

import { useState } from 'react';
import { SeatPicker } from '@/components/box-office/seat-picker';
import { type ExampleRequest, requestSnippet } from '@/lib/docs-code';
import { formatMoney } from '@/lib/money';
import { type PickableSeat, seatName } from '@/lib/seat-picking';
import { RequestCode } from './code';
import { Block, Subheading } from './parts';

const ROWS = ['A', 'B', 'C', 'D', 'E'];
const COLUMNS = 9;
const AISLE = 4;
const TAKEN = new Set(['A6', 'B2', 'B3', 'C7', 'C8', 'D1', 'E5', 'E6']);
const PARTY = 2;

const SEATS: PickableSeat[] = ROWS.flatMap((rowLabel, gridRow) =>
  Array.from({ length: COLUMNS }, (_, gridColumn) => gridColumn)
    .filter((gridColumn) => gridColumn !== AISLE)
    .map((gridColumn, index) => {
      const number = index + 1;
      const isVip = gridRow === ROWS.length - 1;
      return {
        // Ids are made up, but the same on the server and in the browser.
        id: `c1a7f0de-5b0b-4f0e-9d55-0f6c2d1b${(0x7a00 + gridRow * 16 + number).toString(16)}`,
        gridRow,
        gridColumn,
        rowLabel,
        number,
        type: isVip ? 'vip' : 'standard',
        price: isVip ? 800_000 : 400_000,
        available: !TAKEN.has(`${rowLabel}${number}`),
      };
    }),
);
const LAYOUT = { rows: ROWS.length, columns: COLUMNS, seats: SEATS };

/** Picking seats writes them into the request. */
export function PickSeats({
  request,
  children,
}: {
  request: ExampleRequest & { body: object };
  children: React.ReactNode;
}) {
  const [picked, setPicked] = useState(() =>
    SEATS.filter((seat) => ['C3', 'C4'].includes(seatName(seat))),
  );
  const total = picked.reduce((sum, { price }) => sum + price, 0);

  return (
    <Block
      code={
        <RequestCode
          title="Hold the seats"
          snippet={requestSnippet({
            ...request,
            body: { ...request.body, seatIds: picked.map(({ id }) => id) },
          })}
        />
      }
    >
      <Subheading>3. Hold the seats</Subheading>
      {children}
      <div className="rounded-xl bg-card p-4">
        <SeatPicker
          layout={LAYOUT}
          picked={picked}
          party={PARTY}
          currency="NGN"
          onPick={setPicked}
        />
        <p aria-live="polite" className="pt-3 text-center text-sm">
          {picked.length ? (
            <>
              <span className="font-semibold">
                {picked.map(seatName).join(' and ')}
              </span>
              , {formatMoney(total, 'NGN')}
            </>
          ) : (
            'Pick a seat'
          )}
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        Try it: pick other seats and the request changes to match.
      </p>
    </Block>
  );
}
