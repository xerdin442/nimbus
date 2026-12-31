'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { SEAT_NAMES } from '@/components/screens/seat-canvas';
import { Field, FormError } from '@/components/shared/field';
import { LoadError } from '@/components/shared/load-error';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useLeaveGuard } from '@/hooks/use-leave-guard';
import { useLocations, useScreens, useSeatLayout } from '@/hooks/use-locations';
import { useAllMovies } from '@/hooks/use-movies';
import { useRouter } from '@/hooks/use-navigation';
import { useNow } from '@/hooks/use-now';
import { useSession } from '@/hooks/use-session';
import { ORGANIZATION_KEY } from '@/hooks/use-setup';
import {
  showtimesKey,
  useOrganizationSettings,
  useShowtimes,
} from '@/hooks/use-showtimes';
import { canManage } from '@/lib/access';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { parsePrice } from '@/lib/money';
import {
  boardFor,
  findClash,
  localDate,
  nextFreeStart,
  scheduleFor,
  zonedTime,
} from '@/lib/schedule';
import { useModeStore } from '@/lib/store';
import { timeIn } from '@/lib/time-zones';
import {
  SEAT_TYPES,
  type Currency,
  type Location,
  type Movie,
  type OrganizationSettings,
  type SeatPrices,
  type SeatType,
  type ShowtimeView,
} from '@/lib/types';
import { BoardScroller, Hours, Lane, Plan } from './lane';
import { MoviePicker } from './movie-picker';
import { ShowtimeLoader } from './showtime-loader';

interface Values {
  locationId: string;
  screenId: string;
  movieId: string;
  date: string;
  time: string;
  prices: Partial<Record<SeatType, string>>;
}
type Problems = Partial<Record<'movie' | 'screen' | 'date' | 'time', string>>;

const toText = (prices: SeatPrices): Values['prices'] =>
  Object.fromEntries(
    Object.entries(prices).map(([type, minor]) => [type, String(minor / 100)]),
  );

const boardHref = ({ locationId, date }: Values) =>
  `/showtimes?${new URLSearchParams({ location: locationId, date })}`;

function Form({
  locations,
  movies,
  settings,
  currency,
  initial,
  showtime,
}: {
  locations: Location[];
  movies: Movie[];
  settings: OrganizationSettings;
  currency: Currency;
  initial: Values;
  /** The draft being edited. Its movie and screen are fixed. */
  showtime?: ShowtimeView;
}) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const router = useRouter();
  const now = useNow();
  const [openedAt] = useState(now);
  const [values, setValues] = useState(initial);
  const [showProblems, setShowProblems] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const set = (changes: Partial<Values>) => {
    setIsDirty(true);
    setValues((current) => ({ ...current, ...changes }));
  };

  const location = locations.find(({ id }) => id === values.locationId)!;
  const { data: allScreens } = useScreens(values.locationId);
  const screens = allScreens?.filter(({ archivedAt }) => !archivedAt);
  const screenId =
    showtime || screens?.some(({ id }) => id === values.screenId)
      ? values.screenId
      : (screens?.[0]?.id ?? '');
  const { data: layout } = useSeatLayout(screenId);
  const { data: day } = useShowtimes(values.locationId, values.date);

  const others = (day ?? []).filter(
    ({ id, status }) => id !== showtime?.id && status !== 'cancelled',
  );
  const onScreen = others.filter((item) => item.screenId === screenId);

  // Prices start from what this screen, or failing that this location, already charges that day.
  const types = showtime
    ? SEAT_TYPES.filter((type) => showtime.prices[type] !== undefined)
    : SEAT_TYPES.filter((type) =>
        layout?.seats.some((seat) => seat.type === type),
      );
  const usual = toText((onScreen[0] ?? others[0])?.prices ?? {});
  const priceText = (type: SeatType) =>
    values.prices[type] ?? usual[type] ?? '';

  const movie = movies.find(({ id }) => id === values.movieId);
  const title = showtime?.movie.title ?? movie?.title ?? '';
  const startsAt =
    values.date && values.time
      ? zonedTime(location.timezone, values.date, values.time)
      : null;
  const plan = () => {
    if (!startsAt) return null;
    if (showtime) {
      // Moving a draft keeps the length it was scheduled with.
      const shift = startsAt.getTime() - Date.parse(showtime.startsAt);
      const move = (at: string) =>
        new Date(Date.parse(at) + shift).toISOString();
      return {
        startsAt: move(showtime.startsAt),
        endsAt: move(showtime.endsAt),
        cleanupEndsAt: move(showtime.cleanupEndsAt),
      };
    }
    return movie ? scheduleFor(startsAt, movie.runtimeMinutes, settings) : null;
  };
  const times = plan();
  const clash = times && findClash(times, onScreen);
  const freeStart = clash && nextFreeStart(times, onScreen);

  const problems: Problems = {};
  if (!showtime && !movie) problems.movie = 'Choose a movie';
  if (!values.date) problems.date = 'Choose a day';
  if (!startsAt) problems.time = 'Choose a start time';
  else if (startsAt.getTime() <= now) {
    problems.time = 'Pick a time that hasn’t passed yet';
  }
  const priceProblem = (type: SeatType) =>
    parsePrice(priceText(type)) === null
      ? 'Enter a price, or 0 if it’s free'
      : undefined;
  const isReady =
    !Object.keys(problems).length &&
    !clash &&
    types.length > 0 &&
    !types.some(priceProblem);

  const save = useMutation({
    mutationFn: async (publish: boolean) => {
      const input = {
        startsAt: startsAt!.toISOString(),
        prices: Object.fromEntries(
          types.map((type) => [type, parsePrice(priceText(type))!]),
        ),
      };
      const { id } = showtime
        ? await api.showtimes.update(mode, showtime.id, input)
        : await api.showtimes.create(mode, {
            ...input,
            screenId,
            movieId: values.movieId,
          });
      if (!publish) return null;
      // It is saved by now, so a failure here must not look like nothing happened.
      return api.showtimes.change(mode, id, 'publish').then(
        () => null,
        (error: unknown) => error,
      );
    },
    onSuccess: async (publishError, publish) => {
      await queryClient.invalidateQueries({ queryKey: showtimesKey(mode) });
      if (publishError) {
        toast.error(
          `Saved as a draft, but not published. ${errorMessage(publishError)}`,
        );
      } else {
        toast.success(
          `${title} at ${values.time} ${publish ? 'published' : 'saved as a draft'}`,
        );
      }
      router.push(boardHref(values));
    },
  });
  useLeaveGuard(isDirty && !save.isPending && !save.isSuccess);

  const submit = (publish: boolean) => {
    setShowProblems(true);
    if (isReady) save.mutate(publish);
  };
  const board = boardFor(
    location.timezone,
    values.date || localDate(location.timezone, new Date(now)),
    times ? [...onScreen, times] : onScreen,
  );
  const shown = showProblems ? problems : {};

  return (
    <form
      noValidate
      className="grid grid-cols-[minmax(0,1fr)] gap-10"
      onSubmit={(event) => {
        event.preventDefault();
        submit(true);
      }}
    >
      {!showtime && (
        <MoviePicker
          movies={movies}
          value={values.movieId}
          error={shown.movie}
          onChange={(movieId) => set({ movieId })}
        />
      )}
      <div className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {!showtime && (
          <>
            <Field label="Location">
              <NativeSelect
                value={values.locationId}
                onChange={(event) => set({ locationId: event.target.value })}
              >
                {locations.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Screen">
              <NativeSelect
                value={screenId}
                onChange={(event) => set({ screenId: event.target.value })}
              >
                {screens?.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </>
        )}
        <Field label="Day" error={shown.date}>
          <Input
            type="date"
            min={localDate(location.timezone, new Date(now))}
            value={values.date}
            onChange={(event) => set({ date: event.target.value })}
          />
        </Field>
        <Field
          label="Starts at"
          hint={
            times
              ? `Ends ${timeIn(location.timezone, new Date(times.endsAt))}, screen free ${timeIn(location.timezone, new Date(times.cleanupEndsAt))}`
              : `${location.timezone.replaceAll('_', ' ')} time`
          }
          error={shown.time}
        >
          <Input
            type="time"
            value={values.time}
            onChange={(event) => set({ time: event.target.value })}
          />
        </Field>
      </div>

      {screenId && (
        <section aria-label="The screen’s day" className="grid gap-3">
          <BoardScroller board={board} focus={times?.startsAt ?? openedAt}>
            <Hours board={board} timeZone={location.timezone} />
            <Lane
              label="Already on this screen"
              showtimes={onScreen}
              board={board}
              timeZone={location.timezone}
              now={now}
            >
              {times && (
                <Plan
                  board={board}
                  times={times}
                  title={title}
                  clashes={Boolean(clash)}
                />
              )}
            </Lane>
          </BoardScroller>
          <div
            aria-live="polite"
            className="flex min-h-10 flex-wrap items-center gap-3"
          >
            {clash && freeStart ? (
              <>
                <p className="text-destructive">
                  {clash.movie.title} has this screen until{' '}
                  {timeIn(location.timezone, new Date(clash.cleanupEndsAt))}.
                </p>
                {localDate(location.timezone, freeStart) === values.date && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      set({ time: timeIn(location.timezone, freeStart) })
                    }
                  >
                    Start at {timeIn(location.timezone, freeStart)}
                  </Button>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {settings.adsMinutes} minutes of ads and{' '}
                {settings.cleanupMinutes} minutes of cleaning are included.
              </p>
            )}
          </div>
        </section>
      )}

      {screens && !screens.length && !showtime ? (
        <p>
          {location.name} has no screens yet.{' '}
          <TextLink href={`/locations/${location.id}`}>Add one</TextLink>
        </p>
      ) : layout === null && !showtime ? (
        <p>
          This screen needs its seats drawn before it can show anything.{' '}
          <TextLink
            href={`/locations/${values.locationId}/screens/${screenId}`}
          >
            Draw the seats
          </TextLink>
        </p>
      ) : (
        <fieldset>
          <legend className="mb-4 text-xl font-semibold">
            Price of each seat, in {currency}
          </legend>
          <div className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {types.map((type) => (
              <Field
                key={type}
                label={SEAT_NAMES[type]}
                error={showProblems ? priceProblem(type) : undefined}
              >
                <Input
                  inputMode="decimal"
                  value={priceText(type)}
                  onChange={(event) =>
                    set({
                      prices: { ...values.prices, [type]: event.target.value },
                    })
                  }
                />
              </Field>
            ))}
          </div>
        </fieldset>
      )}

      <div className="grid gap-4">
        <FormError
          message={save.error ? errorMessage(save.error) : undefined}
        />
        <div className="flex flex-wrap gap-3">
          <LoadingButton
            type="submit"
            loading={save.isPending && save.variables}
            disabled={save.isPending || !types.length}
          >
            {showtime ? 'Save and publish' : 'Publish showtime'}
          </LoadingButton>
          <LoadingButton
            variant="outline"
            loading={save.isPending && !save.variables}
            disabled={save.isPending || !types.length}
            onClick={() => submit(false)}
          >
            Save as draft
          </LoadingButton>
        </div>
      </div>
    </form>
  );
}

function FormPage({
  title,
  back,
  children,
}: {
  title: string;
  back: { label: string; href: string };
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  if (!session?.organization) return null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
      <header className="grid gap-5">
        <TextLink href={back.href} className="justify-self-start text-sm">
          {back.label}
        </TextLink>
        <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">{title}</h1>
      </header>
      {canManage(session.organization) ? (
        children
      ) : (
        <p>Only owners and managers can change showtimes.</p>
      )}
    </div>
  );
}

export function NewShowtime() {
  const params = useSearchParams();
  const mode = useModeStore((state) => state.mode);
  const locations = useLocations(false);
  const movies = useAllMovies();
  const settings = useOrganizationSettings();
  const organization = useQuery({
    queryKey: ORGANIZATION_KEY,
    queryFn: api.organization.get,
  });
  const failed = [locations, movies, settings, organization].find(
    ({ error, data }) => error && !data,
  );

  const content = () => {
    if (failed) {
      return (
        <LoadError
          what="The form"
          error={failed.error!}
          onRetry={() => void failed.refetch()}
        />
      );
    }
    if (
      !locations.data ||
      !movies.data ||
      !settings.data ||
      !organization.data
    ) {
      return <Skeleton aria-busy className="h-96" />;
    }
    const location =
      locations.data.find(({ id }) => id === params.get('location')) ??
      locations.data[0];
    if (!location) {
      return (
        <p>
          Showtimes run on the screens at your locations.{' '}
          <TextLink href="/locations">Add a location</TextLink>
        </p>
      );
    }
    if (!movies.data.length) {
      return (
        <p>
          There are no movies in {mode} mode yet.{' '}
          <TextLink href="/movies/new">Add a movie</TextLink>
        </p>
      );
    }
    return (
      <Form
        key={mode}
        locations={locations.data}
        movies={movies.data}
        settings={settings.data}
        currency={organization.data.currency}
        initial={{
          locationId: location.id,
          screenId: params.get('screen') ?? '',
          movieId: params.get('movie') ?? '',
          date: params.get('date') ?? localDate(location.timezone, new Date()),
          time: '',
          prices: {},
        }}
      />
    );
  };

  return (
    <FormPage
      title="Add a showtime"
      back={{
        label: 'All showtimes',
        href: `/showtimes?${params}`,
      }}
    >
      {content()}
    </FormPage>
  );
}

export function EditShowtime({ id }: { id: string }) {
  const { data: settings, error, refetch } = useOrganizationSettings();

  return (
    <FormPage
      title="Edit showtime"
      back={{ label: 'Back to the showtime', href: `/showtimes/${id}` }}
    >
      <ShowtimeLoader id={id}>
        {(showtime, location) =>
          showtime.status !== 'draft' ? (
            <p>Only drafts can be edited. Unpublish this showtime first.</p>
          ) : settings ? (
            <Form
              key={showtime.id}
              locations={[location]}
              movies={[]}
              settings={settings}
              currency={showtime.currency}
              showtime={showtime}
              initial={{
                locationId: location.id,
                screenId: showtime.screenId,
                movieId: showtime.movieId,
                date: localDate(location.timezone, new Date(showtime.startsAt)),
                time: timeIn(location.timezone, new Date(showtime.startsAt)),
                prices: toText(showtime.prices),
              }}
            />
          ) : error ? (
            <LoadError
              what="The form"
              error={error}
              onRetry={() => void refetch()}
            />
          ) : (
            <Skeleton aria-busy className="h-96" />
          )
        }
      </ShowtimeLoader>
    </FormPage>
  );
}
