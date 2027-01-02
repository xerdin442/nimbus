'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { SnackPicker } from '@/components/concessions/snack-picker';
import { SoldItems } from '@/components/concessions/sold-items';
import { CopyButton } from '@/components/shared/copy-button';
import { FormError } from '@/components/shared/field';
import { LoadError } from '@/components/shared/load-error';
import { LoadingButton } from '@/components/shared/loading-button';
import { LocationSelect } from '@/components/shared/location-select';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { counterSalesKey, menuKey, useMenu } from '@/hooks/use-concessions';
import { useLocations } from '@/hooks/use-locations';
import { useSession } from '@/hooks/use-session';
import { canManage } from '@/lib/access';
import { api } from '@/lib/api';
import { type Basket, type Snacks, snacksIn, toOrder } from '@/lib/concessions';
import { errorMessage } from '@/lib/errors';
import { formatMoney, parsePrice } from '@/lib/money';
import { useCounterStore, useModeStore } from '@/lib/store';
import type {
  CounterSale,
  CounterSaleInput,
  Currency,
  Location,
} from '@/lib/types';
import { CounterSales } from './counter-sales';
import { LiveSalesNotice } from './live-sales-notice';
import { CashHelper, PaymentMethod } from './payment';
import { SnackLines } from './snack-lines';

const TILL_ID = 'till';
/** Other tills and the website sell from the same stock. */
const REFRESH_MS = 8_000;

interface Sale {
  order: CounterSale;
  /** Cash to hand back, in minor units. */
  change: number;
}

function SnackTill({
  locationId,
  snacks,
  currency,
  onSold,
}: {
  locationId: string;
  snacks: Snacks;
  currency: Currency;
  onSold: (sale: Sale) => void;
}) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<CounterSaleInput['method']>('cash');
  const [received, setReceived] = useState('');

  const { total, lines } = snacks;
  const cash = method === 'cash' ? parsePrice(received) : null;
  const isShort = cash !== null && cash < total;
  const sell = useMutation({
    mutationFn: () =>
      api.concessions.sell(mode, {
        locationId,
        items: toOrder(snacks),
        method,
      }),
    onSuccess: (order) =>
      onSold({ order, change: cash === null ? 0 : cash - total }),
    // Either way the stock has changed.
    onSettled: () => {
      for (const queryKey of [
        menuKey(mode, locationId),
        counterSalesKey(mode),
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });

  return (
    <form
      id={TILL_ID}
      className="scroll-mt-4 [--notch:12px] lg:sticky lg:top-6"
      onSubmit={(event) => {
        event.preventDefault();
        sell.mutate();
      }}
    >
      <div className="grid gap-4 rounded-t-xl bg-card p-5 pb-7 tear-bottom sm:p-6 sm:pb-7 [&>div]:border-t-0 [&>div]:pt-0">
        {lines.length || snacks.short.length ? (
          <SnackLines snacks={snacks} currency={currency} />
        ) : (
          <>
            <h2 className="text-xl font-semibold">Nothing picked yet</h2>
            <p className="text-muted-foreground">
              Tap a snack to add it. Tap again for another.
            </p>
          </>
        )}
        <p className="flex items-baseline justify-between">
          Total
          <span key={total} className="pop type-heading text-4xl tabular-nums">
            {formatMoney(total, currency)}
          </span>
        </p>
      </div>
      <div className="grid gap-5 rounded-b-xl border-t-2 border-dashed border-background bg-card p-5 pt-7 tear-top sm:p-6 sm:pt-7">
        <PaymentMethod method={method} onChange={setMethod} />
        {method === 'cash' && total > 0 && (
          <CashHelper
            total={total}
            currency={currency}
            received={received}
            onChange={setReceived}
          />
        )}
        <FormError
          message={sell.error ? errorMessage(sell.error) : undefined}
        />
        <LoadingButton
          type="submit"
          size="lg"
          disabled={!lines.length || isShort}
          loading={sell.isPending}
        >
          {method === 'cash' ? 'Cash taken' : 'Card paid'}
        </LoadingButton>
      </div>
    </form>
  );
}

/** Change first, then what to hand over. */
function SnacksSold({
  sale: { order, change },
  onNewSale,
}: {
  sale: Sale;
  onNewSale: () => void;
}) {
  const { code, items, total, currency } = order;
  return (
    <section className="grid gap-6">
      <h2 role="status" className="type-heading text-3xl sm:text-4xl">
        {change > 0
          ? `Give back ${formatMoney(change, currency)}`
          : `${formatMoney(total, currency)} paid`}
      </h2>
      <article className="printed flex max-w-2xl flex-col [--notch:14px] sm:flex-row">
        <div className="min-w-0 flex-1 rounded-t-xl bg-card p-5 max-sm:tear-bottom sm:rounded-l-xl sm:rounded-tr-none sm:p-7 sm:tear-right">
          <SoldItems items={items} currency={currency} />
        </div>
        <div className="grid shrink-0 content-start gap-3 rounded-b-xl border-dashed border-background bg-card p-5 max-sm:border-t-2 max-sm:tear-top sm:w-60 sm:rounded-r-xl sm:rounded-bl-none sm:border-l-2 sm:p-7 sm:tear-left">
          <div>
            <p className="text-sm text-muted-foreground">Order code</p>
            <p className="type-heading text-2xl tracking-wide">{code}</p>
          </div>
          <CopyButton value={code} label="the order code" />
        </div>
      </article>
      {/* Ready for Enter, so the next customer isn't kept waiting. */}
      <Button autoFocus className="justify-self-start" onClick={onNewSale}>
        New sale
      </Button>
    </section>
  );
}

function Counter({
  location,
  canEdit,
}: {
  location: Location;
  canEdit: boolean;
}) {
  const menu = useMenu(location.id, REFRESH_MS);
  const [basket, setBasket] = useState<Basket>({});
  const [sale, setSale] = useState<Sale | null>(null);

  if (sale) {
    return (
      <SnacksSold
        sale={sale}
        onNewSale={() => {
          setBasket({});
          setSale(null);
        }}
      />
    );
  }
  if (!menu.data) {
    return menu.error ? (
      <LoadError
        what="The menu"
        error={menu.error}
        onRetry={() => void menu.refetch()}
      />
    ) : (
      <Skeleton aria-busy className="h-96" />
    );
  }
  if (!menu.data.length) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-lg text-muted-foreground">
          There’s nothing on the menu at {location.name} yet.
        </p>
        {canEdit && (
          <TextLink href={`/menu?location=${location.id}`}>
            Open the menu
          </TextLink>
        )}
      </div>
    );
  }

  const snacks = snacksIn(menu.data, basket);
  const [{ currency }] = menu.data;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-label="Pick snacks" className="grid gap-5">
        <SnackPicker menu={menu.data} basket={basket} onChange={setBasket} />
        {snacks.lines.length > 0 && (
          <a
            href={`#${TILL_ID}`}
            className="sticky bottom-3 flex items-center justify-between gap-4 rounded-xl bg-foreground px-5 py-3.5 font-semibold text-background shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"
          >
            Go to payment
            <span className="shrink-0">
              Take {formatMoney(snacks.total, currency)}
            </span>
          </a>
        )}
      </section>
      <SnackTill
        locationId={location.id}
        snacks={snacks}
        currency={currency}
        onSold={setSale}
      />
    </div>
  );
}

/** A sale with no ticket, and the ones before it. */
export function SellSnacks() {
  const params = useSearchParams();
  const mode = useModeStore((state) => state.mode);
  const { data: session } = useSession();
  const { data: locations, error, refetch } = useLocations(false);
  const { locationId, setLocationId } = useCounterStore();
  if (!session?.organization) return null;

  const canEdit = canManage(session.organization);
  const find = (id: string | null) =>
    locations?.find((location) => location.id === id);
  const location =
    find(params.get('location')) ?? find(locationId) ?? locations?.[0];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <TextLink
            href={`/box-office${location ? `?location=${location.id}` : ''}`}
            className="justify-self-start text-sm"
          >
            All showings
          </TextLink>
          <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">
            Snacks only
          </h1>
        </div>
        {location && locations!.length > 1 && (
          <LocationSelect
            locations={locations!}
            value={location.id}
            onChange={(id) => {
              setLocationId(id);
              window.history.replaceState(null, '', `?snacks=&location=${id}`);
            }}
          />
        )}
      </header>
      <LiveSalesNotice />
      {location ? (
        <div
          key={`${mode} ${location.id}`}
          className="grid grid-cols-[minmax(0,1fr)] gap-14"
        >
          <Counter location={location} canEdit={canEdit} />
          <CounterSales location={location} canRefund={canEdit} />
        </div>
      ) : locations ? (
        <p className="text-lg text-muted-foreground">
          There are no locations to sell at yet.
        </p>
      ) : error ? (
        <LoadError
          what="Your locations"
          error={error}
          onRetry={() => void refetch()}
        />
      ) : (
        <Skeleton aria-busy className="h-96" />
      )}
    </div>
  );
}
