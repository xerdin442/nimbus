'use client';

import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/shared/icon-button';
import { Poster } from '@/components/movies/poster';
import { SEAT_NAMES, SeatShape } from '@/components/screens/seat-canvas';
import { SnackPicker } from '@/components/concessions/snack-picker';
import { LoadError } from '@/components/shared/load-error';
import { TextLink } from '@/components/shared/text-link';
import { Skeleton } from '@/components/ui/skeleton';
import { ShowtimeLoader } from '@/components/showtimes/showtime-loader';
import { useMenu } from '@/hooks/use-concessions';
import { useRouter } from '@/hooks/use-navigation';
import { useNow } from '@/hooks/use-now';
import { useShowtimeSeats } from '@/hooks/use-showtimes';
import { type Basket, snacksIn } from '@/lib/concessions';
import { formatMoney } from '@/lib/money';
import { formatMoment, localDate } from '@/lib/schedule';
import {
  bestSeats,
  MAX_SEATS,
  type PickableSeat,
  seatName,
} from '@/lib/seat-picking';
import {
  type Currency,
  type Location,
  SEAT_TYPES,
  type ShowtimeSeats,
  type ShowtimeView,
} from '@/lib/types';
import { SeatPicker } from './seat-picker';
import { Sold } from './sold';
import { type Sale, Till } from './till';

const TILL_ID = 'till';
/** Other tills and the website sell the same seats. */
const REFRESH_MS = 8_000;
const USUAL_PARTY = 2;

function PartySize({
  party,
  onChange,
}: {
  party: number;
  onChange: (party: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <IconButton
        variant="outline"
        label="One seat fewer"
        disabled={party === 1}
        onClick={() => onChange(party - 1)}
      >
        <Minus />
      </IconButton>
      <p aria-live="polite" className="w-24 text-center">
        <span key={party} className="pop type-heading inline-block text-3xl">
          {party}
        </span>{' '}
        {party === 1 ? 'seat' : 'seats'}
      </p>
      <IconButton
        variant="outline"
        label="One seat more"
        disabled={party === MAX_SEATS}
        onClick={() => onChange(party + 1)}
      >
        <Plus />
      </IconButton>
    </div>
  );
}

/** The key to the seat types. Each one also finds its best free seats. */
function BestSeats({
  layout,
  party,
  currency,
  onPick,
}: {
  layout: ShowtimeSeats;
  party: number;
  currency: Currency;
  onPick: (seats: PickableSeat[]) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Pick the best"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {SEAT_TYPES.map((type) => {
        const ofType = layout.seats.filter((seat) => seat.type === type);
        if (!ofType.length) return null;
        const free = ofType.filter(({ available }) => available).length;
        return (
          <button
            key={type}
            type="button"
            disabled={free === 0}
            onClick={() => onPick(bestSeats(layout, type, party))}
            className="seat-tool flex shrink-0 cursor-pointer items-center gap-2.5 rounded-lg border border-input py-2 pr-3.5 pl-2.5 text-left text-sm outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg viewBox="0 0 1 1" aria-hidden className="size-7">
              <SeatShape type={type} />
            </svg>
            <span>
              <span className="block font-semibold">
                Best {SEAT_NAMES[type].toLowerCase().replace('vip', 'VIP')}
              </span>
              <span className="text-muted-foreground tabular-nums">
                {ofType[0].price
                  ? formatMoney(ofType[0].price, currency)
                  : 'Free'}
                , {free ? `${free} left` : 'sold out'}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Selling({
  showtime,
  location,
  onSold,
}: {
  showtime: ShowtimeView;
  location: Location;
  onSold: (sale: Sale) => void;
}) {
  const { movie, screen, startsAt, currency } = showtime;
  const now = useNow();
  const isPublished = showtime.status === 'published';
  const isOnSale = isPublished && Date.parse(showtime.endsAt) > now;
  const seats = useShowtimeSeats(showtime.id, isPublished, REFRESH_MS);
  const [party, setParty] = useState(USUAL_PARTY);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const menu = useMenu(location.id, REFRESH_MS);
  const [basket, setBasket] = useState<Basket>({});
  const snacks = snacksIn(menu.data, basket);

  const chosen = pickedIds.flatMap(
    (id) => seats.data?.seats.find((seat) => seat.id === id) ?? [],
  );
  const picked = chosen.filter(({ available }) => available);
  const lost = chosen.filter(({ available }) => !available);
  const pick = (next: PickableSeat[]) =>
    setPickedIds(
      [...next]
        .sort((a, b) => a.gridRow - b.gridRow || a.gridColumn - b.gridColumn)
        .map(({ id }) => id),
    );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <header className="flex gap-5 sm:gap-7">
        <Poster
          title={movie.title}
          url={movie.posterUrl}
          className="w-20 shrink-0 self-start sm:w-28"
        />
        <div className="grid min-w-0 content-start gap-2">
          <TextLink
            href={`/box-office?${new URLSearchParams({ location: location.id, date: localDate(location.timezone, new Date(startsAt)) })}`}
            className="justify-self-start text-sm"
          >
            All showings
          </TextLink>
          <h1 className="unsqueeze type-heading text-3xl wrap-anywhere sm:text-5xl">
            {movie.title}
          </h1>
          <p className="text-lg">
            {formatMoment(location.timezone, startsAt)}, {screen.name}
            {screen.format && ` (${screen.format})`}
          </p>
        </div>
      </header>
      {!isOnSale ? (
        <p className="justify-self-start rounded-lg bg-card px-4 py-3">
          {showtime.status === 'cancelled'
            ? 'This showing was cancelled.'
            : showtime.status === 'draft'
              ? 'This showing is still a draft. It goes on sale once it’s published.'
              : 'This showing has ended.'}
        </p>
      ) : seats.data ? (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section
            aria-label="Pick seats"
            className="grid grid-cols-[minmax(0,1fr)] gap-5"
          >
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <PartySize
                party={party}
                onChange={(next) => {
                  setParty(next);
                  if (picked.length > next) pick(picked.slice(0, next));
                }}
              />
              <BestSeats
                layout={seats.data}
                party={party}
                currency={currency}
                onPick={pick}
              />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl bg-card p-3 sm:p-6">
              <SeatPicker
                layout={seats.data}
                picked={picked}
                party={party}
                currency={currency}
                onPick={pick}
              />
              <p className="text-center text-sm text-muted-foreground">
                Faded seats are taken.
              </p>
            </div>
            {menu.data?.length ? (
              <section className="grid gap-4 pt-3">
                <h2 className="type-heading text-2xl sm:text-3xl">
                  Add snacks
                </h2>
                <SnackPicker
                  menu={menu.data}
                  basket={basket}
                  onChange={setBasket}
                />
              </section>
            ) : null}
            {picked.length > 0 && (
              <a
                href={`#${TILL_ID}`}
                className="sticky bottom-3 flex items-center justify-between gap-4 rounded-xl bg-foreground px-5 py-3.5 font-semibold text-background shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"
              >
                <span className="min-w-0 truncate">
                  {picked.map(seatName).join(', ')}
                  {snacks.lines.length > 0 && ' and snacks'}
                </span>
                <span className="shrink-0">
                  Take{' '}
                  {formatMoney(
                    picked.reduce(
                      (sum, { price }) => sum + price,
                      snacks.total,
                    ),
                    currency,
                  )}
                </span>
              </a>
            )}
          </section>
          <Till
            id={TILL_ID}
            showtime={showtime}
            picked={picked}
            lost={lost}
            snacks={snacks}
            onPick={pick}
            onSold={onSold}
          />
        </div>
      ) : seats.error ? (
        <LoadError
          what="The seats"
          error={seats.error}
          onRetry={() => void seats.refetch()}
        />
      ) : (
        <Skeleton aria-busy className="h-96" />
      )}
    </div>
  );
}

/** One showing: pick seats, take the money, hand over the tickets. */
export function SellSeats({ showtimeId }: { showtimeId: string }) {
  const router = useRouter();
  const [sale, setSale] = useState<Sale | null>(null);

  return (
    <ShowtimeLoader
      id={showtimeId}
      back={{ href: '/box-office', label: 'All showings' }}
    >
      {(showtime, location) =>
        sale ? (
          <Sold
            sale={sale}
            showtime={showtime}
            location={location}
            onSellAgain={() => setSale(null)}
            onNewSale={() => router.push('/box-office')}
          />
        ) : (
          <Selling showtime={showtime} location={location} onSold={setSale} />
        )
      }
    </ShowtimeLoader>
  );
}
