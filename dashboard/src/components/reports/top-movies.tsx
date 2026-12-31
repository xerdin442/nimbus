import { Poster } from '@/components/movies/poster';
import { Link } from '@/components/shared/link';
import { formatMoney } from '@/lib/money';
import type { Currency, TopMovie } from '@/lib/types';

/** Best earners first. Each bar is measured against the top one. */
export function TopMovies({
  movies,
  currency,
}: {
  movies: TopMovie[];
  currency: Currency;
}) {
  const best = Math.max(1, movies[0]?.netRevenue ?? 0);

  return (
    <section className="grid content-start gap-4">
      <h2 className="flex min-h-9 items-center text-xl font-semibold">
        Top movies
      </h2>
      <ol className="grid gap-4">
        {movies.map(
          ({ movieId, title, posterUrl, netRevenue, ticketsSold }) => (
            <li key={movieId}>
              <Link
                href={`/movies/${movieId}`}
                className="group flex items-center gap-4 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Poster
                  title={title}
                  url={posterUrl}
                  className="w-14 shrink-0 transition-transform duration-200 group-hover:-rotate-3"
                />
                <span className="grid min-w-0 flex-1 gap-1.5">
                  <span className="font-semibold wrap-anywhere decoration-input underline-offset-4 group-hover:underline">
                    {title}
                  </span>
                  <span aria-hidden className="h-2">
                    <span
                      className="block h-full rounded-r-sm bg-velvet transition-[width] duration-300"
                      style={{ width: `${(netRevenue / best) * 100}%` }}
                    />
                  </span>
                  <span className="flex flex-wrap justify-between gap-x-3 text-sm tabular-nums">
                    <span>{formatMoney(netRevenue, currency)}</span>
                    <span className="text-muted-foreground">
                      {ticketsSold.toLocaleString('en')}{' '}
                      {ticketsSold === 1 ? 'ticket' : 'tickets'}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          ),
        )}
      </ol>
    </section>
  );
}
