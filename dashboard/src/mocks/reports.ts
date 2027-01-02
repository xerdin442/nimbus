import { addDays, localDate, zonedTime } from '@/lib/schedule';
import { timeIn } from '@/lib/time-zones';
import type {
  ConcessionFigures,
  Currency,
  DateRange,
  Location,
  ReportDay,
  ReportShowtime,
  ReportSummary,
  Reservation,
  TopMovie,
} from '@/lib/types';
import { counterSalesFor } from './concessions';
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
  const paid = reservations.filter(({ confirmedAt }) => confirmedAt);
  const returned = reservations.filter(
    ({ refund }) => refund && refund.status !== 'failed',
  );
  const all = (items: Reservation[]) =>
    items.reduce((sum, { total }) => sum + total, 0);
  const snacks = (items: Reservation[]) =>
    items.reduce((sum, { concessions }) => sum + (concessions?.total ?? 0), 0);
  const concessions = {
    orders: confirmed.filter((item) => item.concessions).length,
    revenue: snacks(paid),
    refunds: snacks(returned),
    netRevenue: snacks(paid) - snacks(returned),
  };
  const revenue = all(paid) - concessions.revenue;
  const refunds = all(returned) - concessions.refunds;
  return {
    reservations: confirmed.length,
    ticketsSold,
    revenue,
    refunds,
    netRevenue: revenue - refunds,
    concessions,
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

const noConcessions = (): ConcessionFigures => ({
  orders: 0,
  revenue: 0,
  refunds: 0,
  netRevenue: 0,
});

const addConcessions = (to: ConcessionFigures, from: ConcessionFigures) => {
  to.orders += from.orders;
  to.revenue += from.revenue;
  to.refunds += from.refunds;
  to.netRevenue += from.netRevenue;
};

/** Added up as the API does it, from the live showings that start in the range. */
export const reportFor = (
  data: MockData,
  location: Location,
  { startDate, endDate }: DateRange,
  currency: Currency,
): {
  rows: ReportShowtime[];
  counterSales: ConcessionFigures;
  summary: ReportSummary;
} => {
  const { id, timezone } = location;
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

  const totals = { ...noSales, concessions: noConcessions() };
  const days = new Map<string, ReportDay>();
  const dayOf = (date: string): ReportDay => {
    const day = days.get(date) ?? {
      ...noSales,
      date,
      concessions: noConcessions(),
    };
    days.set(date, day);
    return day;
  };
  const counterSales = noConcessions();
  for (const sale of counterSalesFor(data, location, 'live', {
    startDate,
    endDate,
  })) {
    const refunds = sale.refundedAt ? sale.total : 0;
    const figures = {
      orders: sale.refundedAt ? 0 : 1,
      revenue: sale.total,
      refunds,
      netRevenue: sale.total - refunds,
    };
    const day = dayOf(localDate(timezone, new Date(sale.createdAt)));
    for (const to of [counterSales, totals.concessions, day.concessions]) {
      addConcessions(to, figures);
    }
  }
  const movies = new Map<string, TopMovie & Sales>();
  for (const row of rows) {
    addTo(totals, row);
    const day = dayOf(dateOf(row));
    addTo(day, row);
    addConcessions(totals.concessions, row.concessions);
    addConcessions(day.concessions, row.concessions);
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
    counterSales,
    summary: {
      totals: {
        ...totals,
        seatsSold,
        capacity,
        occupancyPct: percent(seatsSold, capacity),
        currency,
      },
      byDay: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
      topMovies: [...movies.values()]
        .sort((a, b) => b.netRevenue - a.netRevenue)
        .slice(0, 10),
    },
  };
};

export const reportCsv = (
  { rows, counterSales, summary }: ReturnType<typeof reportFor>,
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
    money(row.concessions.netRevenue),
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
      'Ticket revenue',
      'Ticket refunds',
      'Net ticket revenue',
      'Net concession revenue',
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
    ...(counterSales.revenue
      ? [
          [
            'Snacks-only sales',
            ...Array<string>(12).fill(''),
            money(counterSales.netRevenue),
            totals.currency,
          ],
        ]
      : []),
    ['Total', '', '', '', '', ...figures(totals)],
  ]
    .map((cells) =>
      cells.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','),
    )
    .join('\n');
};
