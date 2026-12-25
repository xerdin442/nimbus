import { addDays, localDate, zonedTime } from '@/lib/schedule';
import { timeIn } from '@/lib/time-zones';
import type {
  Currency,
  DateRange,
  Location,
  ReportDay,
  ReportShowtime,
  ReportSummary,
  TopMovie,
} from '@/lib/types';
import type { MockData } from './data';
import { layoutFor, reservationsFor } from './reservations';
import type { MockShowtime } from './showtimes';

const percent = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 1000) / 10 : 0;

const countSales = (data: MockData, showtime: MockShowtime) => {
  const reservations = reservationsFor(data, showtime);
  const confirmed = reservations.filter(({ status }) => status === 'confirmed');
  const ticketsSold = confirmed.reduce(
    (sum, { seats }) => sum + seats.length,
    0,
  );
  const revenue = reservations
    .filter(({ confirmedAt }) => confirmedAt)
    .reduce((sum, { total }) => sum + total, 0);
  const refunds = reservations.reduce(
    (sum, { refund }) =>
      refund && refund.status !== 'failed' ? sum + refund.amount : sum,
    0,
  );
  return {
    reservations: confirmed.length,
    ticketsSold,
    revenue,
    refunds,
    netRevenue: revenue - refunds,
  };
};

/** Sales of finished showings by showtime id: counting months of them again would freeze a phone. */
const counted = new Map<string, ReturnType<typeof countSales>>();

const salesOf = (data: MockData, showtime: MockShowtime) => {
  const { id, endsAt } = showtime;
  const isTouched =
    data.sales.some(({ showtimeId }) => showtimeId === id) ||
    Object.keys(data.reservationChanges).some((key) =>
      key.startsWith(`${id}~`),
    );
  if (isTouched || Date.parse(endsAt) > Date.now()) {
    return countSales(data, showtime);
  }
  const sales = counted.get(id) ?? countSales(data, showtime);
  counted.set(id, sales);
  return sales;
};

const rowFor = (data: MockData, showtime: MockShowtime): ReportShowtime => {
  const movie = data.movies.find(({ id }) => id === showtime.movieId)!;
  const sales = salesOf(data, showtime);
  const { capacity } = layoutFor(data, showtime);
  return {
    ...sales,
    showtimeId: showtime.id,
    startsAt: showtime.startsAt,
    movieId: movie.id,
    movieTitle: movie.title,
    posterUrl: movie.posterUrl,
    screenName: data.screens.find(({ id }) => id === showtime.screenId)!.name,
    status: showtime.status as ReportShowtime['status'],
    capacity,
    seatsSold: sales.ticketsSold,
    occupancyPct: percent(sales.ticketsSold, capacity),
  };
};

const noSales = {
  reservations: 0,
  ticketsSold: 0,
  revenue: 0,
  refunds: 0,
  netRevenue: 0,
};
type Sales = typeof noSales;

const addTo = (sales: Sales, row: ReportShowtime) => {
  for (const key of Object.keys(noSales) as (keyof Sales)[]) {
    sales[key] += row[key];
  }
};

/** Added up as the API does it, from the live showings that start in the range. */
export const reportFor = (
  data: MockData,
  { id, timezone }: Location,
  { startDate, endDate }: DateRange,
  currency: Currency,
): { rows: ReportShowtime[]; summary: ReportSummary } => {
  const dateOf = ({ startsAt }: { startsAt: string }) =>
    localDate(timezone, new Date(startsAt));
  const midnight = (date: string) =>
    zonedTime(timezone, date, '00:00').toISOString();
  const from = midnight(startDate);
  const to = midnight(addDays(endDate, 1));
  const rows = data.showtimes
    .filter(
      (item) =>
        item.locationId === id &&
        item.mode === 'live' &&
        item.status !== 'draft' &&
        item.startsAt >= from &&
        item.startsAt < to,
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((item) => rowFor(data, item));

  const totals = { ...noSales };
  const days = new Map<string, ReportDay>();
  const movies = new Map<string, TopMovie & Sales>();
  for (const row of rows) {
    addTo(totals, row);
    const date = dateOf(row);
    if (!days.has(date)) days.set(date, { ...noSales, date });
    addTo(days.get(date)!, row);
    const { movieId, movieTitle: title, posterUrl } = row;
    if (!movies.has(movieId)) {
      movies.set(movieId, { ...noSales, movieId, title, posterUrl });
    }
    addTo(movies.get(movieId)!, row);
  }

  const shown = rows.filter(({ status }) => status !== 'cancelled');
  const seatsSold = shown.reduce((sum, row) => sum + row.seatsSold, 0);
  const capacity = shown.reduce((sum, row) => sum + row.capacity, 0);
  return {
    rows,
    summary: {
      totals: {
        ...totals,
        seatsSold,
        capacity,
        occupancyPct: percent(seatsSold, capacity),
        currency,
      },
      byDay: [...days.values()],
      topMovies: [...movies.values()]
        .sort((a, b) => b.netRevenue - a.netRevenue)
        .slice(0, 10),
    },
  };
};

export const reportCsv = (
  { rows, summary }: ReturnType<typeof reportFor>,
  { timezone }: Location,
): string => {
  const money = (minor: number) => (minor / 100).toFixed(2);
  const { totals } = summary;
  const figures = (row: ReportShowtime | ReportSummary['totals']) => [
    row.capacity,
    row.seatsSold,
    row.occupancyPct,
    row.reservations,
    row.ticketsSold,
    money(row.revenue),
    money(row.refunds),
    money(row.netRevenue),
    totals.currency,
  ];
  return [
    [
      'Date',
      'Start time',
      'Movie',
      'Screen',
      'Status',
      'Capacity',
      'Seats sold',
      'Occupancy %',
      'Reservations',
      'Tickets sold',
      'Revenue',
      'Refunds',
      'Net revenue',
      'Currency',
    ],
    ...rows.map((row) => [
      localDate(timezone, new Date(row.startsAt)),
      timeIn(timezone, new Date(row.startsAt)),
      row.movieTitle,
      row.screenName,
      row.status,
      ...figures(row),
    ]),
    ['Total', '', '', '', '', ...figures(totals)],
  ]
    .map((cells) =>
      cells.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','),
    )
    .join('\n');
};
