'use client';

import { Pencil, Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { IconButton } from '@/components/shared/icon-button';
import { LoadError } from '@/components/shared/load-error';
import { LocationSelect } from '@/components/shared/location-select';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useMenu } from '@/hooks/use-concessions';
import { useLocations } from '@/hooks/use-locations';
import { useSession } from '@/hooks/use-session';
import { useOrganization } from '@/hooks/use-settings';
import { canManage } from '@/lib/access';
import { CATEGORY_NAMES, isLow } from '@/lib/concessions';
import { formatMoney } from '@/lib/money';
import { useCounterStore, useModeStore } from '@/lib/store';
import {
  CONCESSION_CATEGORIES,
  type ConcessionItem,
  type Currency,
  type Location,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { ItemDialog } from './item-dialog';
import { SnackPicture } from './snack-picture';
import { StockControl } from './stock-control';

/** Sales at the counter and online change the counts. */
const REFRESH_MS = 15_000;

const stateOf = (item: ConcessionItem) =>
  item.isSoldOut
    ? 'Sold out'
    : item.stockCount === 0
      ? 'None left'
      : isLow(item)
        ? `Only ${item.stockCount} left`
        : null;

function ItemCard({
  item,
  location,
  canEdit,
  turn,
}: {
  item: ConcessionItem;
  location: Location;
  canEdit: boolean;
  turn: number;
}) {
  const { name, description, category, price, currency, imageUrl } = item;
  const state = stateOf(item);

  return (
    <li
      className="served grid content-between gap-4 rounded-xl bg-card p-4"
      style={{ '--turn': turn } as React.CSSProperties}
    >
      <div className="flex gap-4">
        <SnackPicture
          category={category}
          url={imageUrl}
          className={cn(
            'size-24 transition-[filter,opacity] duration-300',
            !item.available && 'opacity-60 grayscale',
          )}
        />
        <div className="grid min-w-0 flex-1 content-start gap-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold wrap-anywhere">{name}</h3>
            {canEdit && (
              <ItemDialog
                trigger={
                  <IconButton
                    variant="ghost"
                    size="icon"
                    label={`Edit ${name}`}
                    className="-mt-1 -mr-1"
                  >
                    <Pencil />
                  </IconButton>
                }
                item={item}
                location={location}
                currency={currency}
              />
            )}
          </div>
          <p className="type-heading text-xl tabular-nums">
            {formatMoney(price, currency)}
          </p>
          {description && (
            <p className="line-clamp-2 text-sm text-muted-foreground">
              {description}
            </p>
          )}
          {state && (
            <p
              key={state}
              className="pop justify-self-start text-sm font-semibold text-destructive"
            >
              {state}
            </p>
          )}
        </div>
      </div>
      <div className="border-t pt-4">
        <StockControl item={item} />
      </div>
    </li>
  );
}

function Items({
  location,
  currency,
  canEdit,
}: {
  location: Location;
  currency?: Currency;
  canEdit: boolean;
}) {
  const mode = useModeStore((state) => state.mode);
  const { data: menu, error, refetch } = useMenu(location.id, REFRESH_MS);

  if (!menu) {
    return error ? (
      <LoadError what="The menu" error={error} onRetry={() => void refetch()} />
    ) : (
      <Skeleton aria-busy className="h-96" />
    );
  }
  if (!menu.length) {
    return (
      <div className="grid justify-items-start gap-4">
        <p className="max-w-[56ch] text-lg text-muted-foreground">
          There’s nothing on the menu at {location.name} in {mode} mode yet.
          {canEdit &&
            ' Add what you sell, and it shows up at the box office and on your site.'}
        </p>
        {canEdit && currency && (
          <AddItem location={location} currency={currency} />
        )}
      </div>
    );
  }
  return (
    <div className="grid gap-10">
      {CONCESSION_CATEGORIES.map((category) => {
        const items = menu.filter((item) => item.category === category);
        if (!items.length) return null;
        const before = menu.indexOf(items[0]);
        return (
          <section key={category} className="grid gap-4">
            <h2 className="type-heading text-2xl sm:text-3xl">
              {CATEGORY_NAMES[category]}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(21rem,1fr))]">
              {items.map((item, index) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  location={location}
                  canEdit={canEdit}
                  turn={before + index}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function AddItem(props: { location: Location; currency: Currency }) {
  return (
    <ItemDialog
      trigger={
        <Button>
          <Plus />
          Add item
        </Button>
      }
      {...props}
    />
  );
}

/** What each location sells besides tickets. */
export function Menu() {
  const params = useSearchParams();
  const { data: session } = useSession();
  const { data: locations, error, refetch } = useLocations(false);
  const { locationId, setLocationId } = useCounterStore();
  const find = (id: string | null) =>
    locations?.find((location) => location.id === id);
  const location =
    find(params.get('location')) ?? find(locationId) ?? locations?.[0];
  const menu = useMenu(location?.id ?? '');
  const organization = useOrganization();
  if (!session?.organization) return null;

  const canEdit = canManage(session.organization);
  const currency = organization.data?.currency;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">Menu</h1>
        <div className="flex flex-wrap gap-3">
          {location && locations!.length > 1 && (
            <LocationSelect
              locations={locations!}
              value={location.id}
              onChange={(id) => {
                setLocationId(id);
                window.history.replaceState(null, '', `?location=${id}`);
              }}
            />
          )}
          {location && canEdit && currency && Boolean(menu.data?.length) && (
            <AddItem location={location} currency={currency} />
          )}
        </div>
      </header>
      {location ? (
        <Items
          key={location.id}
          location={location}
          currency={currency}
          canEdit={canEdit}
        />
      ) : locations ? (
        <p className="text-lg text-muted-foreground">
          Each location has its own menu, and there are none yet.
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
