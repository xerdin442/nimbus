'use client';

import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useRef } from 'react';
import { IconButton } from '@/components/shared/icon-button';
import { LoadError } from '@/components/shared/load-error';
import { LoadingButton } from '@/components/shared/loading-button';
import { LocationSelect } from '@/components/shared/location-select';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useLocations } from '@/hooks/use-locations';
import { useMode } from '@/hooks/use-mode';
import { useNow } from '@/hooks/use-now';
import { useReportDownload, useReportSummary } from '@/hooks/use-reports';
import { useSession } from '@/hooks/use-session';
import { canManage } from '@/lib/access';
import { ApiError } from '@/lib/api-client';
import {
  daysIn,
  formatRange,
  incomeOf,
  type Period,
  periodsIn,
  rangeBefore,
  rangeFrom,
} from '@/lib/reports';
import { formatDate, localDate } from '@/lib/schedule';
import type { DateRange, Location } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Figures } from './figures';
import { RangePicker } from './range-picker';
import { SalesChart } from './sales-chart';
import { Showings } from './showings';
import { TopMovies } from './top-movies';

function TooFarBack({
  error,
  range,
  onDates,
}: {
  error: ApiError;
  range: DateRange;
  onDates: (range: DateRange) => void;
}) {
  const { days, earliest } = error.details as {
    days: number;
    earliest: string;
  };
  const day = formatDate(earliest, { day: 'numeric', month: 'long' });
  return (
    <div role="alert" className="grid justify-items-start gap-4">
      <p className="max-w-[56ch] text-lg">
        Your plan keeps reports for {days} days, so they go back to {day}.
      </p>
      <Button
        variant="outline"
        onClick={() =>
          onDates({
            startDate: earliest,
            endDate: range.endDate < earliest ? earliest : range.endDate,
          })
        }
      >
        Start from {day}
      </Button>
    </div>
  );
}

function Report({
  location: { id: locationId, name, timezone },
  range,
  today,
  picked,
  onPick,
  onDates,
}: {
  location: Location;
  range: DateRange;
  today: string;
  /** The first day of the picked column. */
  picked: string | null;
  onPick: (startDate: string | null) => void;
  onDates: (range: DateRange) => void;
}) {
  const query = { locationId, ...range };
  const summary = useReportSummary(query);
  // Left out quietly when it's further back than the plan keeps.
  const before = useReportSummary({ locationId, ...rangeBefore(range) });
  const showingsRef = useRef<HTMLElement>(null);

  if (summary.error) {
    const { error } = summary;
    return error instanceof ApiError &&
      error.code === 'report_history_limited' ? (
      <TooFarBack error={error} range={range} onDates={onDates} />
    ) : (
      <LoadError
        what="The report"
        error={error}
        onRetry={() => void summary.refetch()}
      />
    );
  }
  if (!summary.data) {
    return (
      <div aria-busy className="grid gap-10">
        <Skeleton className="h-60" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  const { totals, byDay, topMovies } = summary.data;
  if (!byDay.length && !summary.isPlaceholderData) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="max-w-[56ch] text-lg text-muted-foreground">
          {name} had no live showings from {formatRange(range, today)}. Reports
          count each sale on the day of its showing.
        </p>
        <TextLink href={`/showtimes?location=${locationId}`}>
          Open the schedule
        </TextLink>
      </div>
    );
  }

  const { unit, periods } = periodsIn(range, byDay);
  const index = periods.findIndex(({ startDate }) => startDate === picked);
  const period: Period | undefined = periods[index];
  const shown = period
    ? { locationId, startDate: period.startDate, endDate: period.endDate }
    : query;

  return (
    <div
      aria-busy={summary.isPlaceholderData}
      className={cn(
        'grid grid-cols-[minmax(0,1fr)] gap-12 transition-opacity',
        summary.isPlaceholderData && 'opacity-50',
      )}
    >
      <Figures
        totals={totals}
        before={
          before.isPlaceholderData || !before.data
            ? undefined
            : incomeOf(before.data.totals)
        }
        days={daysIn(range)}
      />
      <SalesChart
        key={`${locationId} ${range.startDate} ${range.endDate}`}
        unit={unit}
        periods={periods}
        currency={totals.currency}
        today={today}
        picked={period?.startDate ?? null}
        onPick={(next) => {
          onPick(next?.startDate ?? null);
          const section = showingsRef.current!;
          if (next && section.getBoundingClientRect().top > innerHeight * 0.8) {
            section.scrollIntoView({ behavior: 'smooth' });
          }
        }}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-12 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section
          ref={showingsRef}
          className="grid scroll-mt-20 content-start gap-4 max-xl:order-last"
        >
          <div className="flex min-h-9 flex-wrap items-center gap-x-1 gap-y-2">
            <h2 className="mr-auto text-xl font-semibold">
              {period
                ? `Showings on ${formatRange(period, today)}`
                : 'Every showing'}
            </h2>
            {period && (
              <div className="-ml-4 flex items-center gap-1 sm:ml-0">
                <Button variant="ghost" onClick={() => onPick(null)}>
                  Show all
                </Button>
                <IconButton
                  variant="ghost"
                  label={`The ${unit} before`}
                  disabled={index === 0}
                  onClick={() => onPick(periods[index - 1].startDate)}
                >
                  <ChevronLeft />
                </IconButton>
                <IconButton
                  variant="ghost"
                  label={`The ${unit} after`}
                  disabled={index === periods.length - 1}
                  onClick={() => onPick(periods[index + 1].startDate)}
                >
                  <ChevronRight />
                </IconButton>
              </div>
            )}
          </div>
          <Showings
            query={shown}
            timeZone={timezone}
            currency={totals.currency}
          />
        </section>
        <TopMovies movies={topMovies} currency={totals.currency} />
      </div>
    </div>
  );
}

function LiveReports() {
  const params = useSearchParams();
  const now = useNow();
  const active = useLocations(false);
  // Closed locations still have their history.
  const archived = useLocations(true);
  const locations = active.data &&
    archived.data && [...active.data, ...archived.data];
  const location =
    locations?.find(({ id }) => id === params.get('location')) ??
    locations?.[0];
  const today = localDate(location?.timezone ?? 'UTC', new Date(now));
  const { days, startDate, endDate } = rangeFrom(params, today);
  const range = { startDate, endDate };
  const download = useReportDownload(
    `${location?.name.replace(/\W+/g, '-').toLowerCase()}-${startDate}-to-${endDate}.csv`,
  );

  // Kept in the address, so opening a showing and coming back finds the same report.
  const show = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
      if (value === null) next.delete(name);
      else next.set(name, value);
    }
    window.history.replaceState(null, '', `?${next}`);
  };
  const showDates = (dates: DateRange) =>
    show({ from: dates.startDate, to: dates.endDate, days: null, day: null });

  if (!locations) {
    const error = active.error ?? archived.error;
    return error ? (
      <LoadError
        what="Your locations"
        error={error}
        onRetry={() => void Promise.all([active.refetch(), archived.refetch()])}
      />
    ) : (
      <Skeleton aria-busy className="h-80" />
    );
  }
  if (!location) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-lg text-muted-foreground">
          Reports are kept for each location, and there are none yet.
        </p>
        <TextLink href="/locations">Add a location</TextLink>
      </div>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <RangePicker
          range={range}
          days={days}
          onDays={(count) =>
            show({ days: String(count), from: null, to: null, day: null })
          }
          onDates={showDates}
        />
        <div className="flex gap-3 max-sm:w-full max-sm:*:flex-1">
          {locations.length > 1 && (
            <LocationSelect
              locations={locations}
              value={location.id}
              onChange={(id) => show({ location: id, day: null })}
            />
          )}
          <LoadingButton
            variant="outline"
            loading={download.isPending}
            onClick={() =>
              download.mutate({ locationId: location.id, ...range })
            }
          >
            <Download />
            Download CSV
          </LoadingButton>
        </div>
      </div>
      <Report
        location={location}
        range={range}
        today={today}
        picked={params.get('day')}
        onPick={(day) => show({ day })}
        onDates={showDates}
      />
    </>
  );
}

export function Reports() {
  const { data: session } = useSession();
  const { mode, switchMode } = useMode();
  if (!session?.organization) return null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
      <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">Reports</h1>
      {!canManage(session.organization) ? (
        <p className="text-lg text-muted-foreground">
          Reports are for owners and managers.
        </p>
      ) : mode === 'test' ? (
        <div className="grid justify-items-start gap-4">
          <p className="max-w-[56ch] text-lg text-muted-foreground">
            Reports only count live sales, so practice bookings never end up in
            your figures.
          </p>
          <Button onClick={() => switchMode('live')}>
            Switch to live mode
          </Button>
        </div>
      ) : (
        <LiveReports />
      )}
    </div>
  );
}
