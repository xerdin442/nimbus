import type { Mode, MovieInput } from '@/lib/types';
import type { MockMovie } from './data';

/** Every film here is invented. Without a poster image, the dashboard draws one. */
const film = (
  title: string,
  runtimeMinutes: number,
  rating: string | null,
  genres: string[],
  synopsis: string,
  language = 'English',
): MovieInput => ({
  title,
  runtimeMinutes,
  rating,
  genres,
  synopsis,
  language,
  posterUrl: null,
  trailerUrl: null,
});

// Oldest first, so the last one opens the list.
const FILMS = [
  film(
    'Salt Road',
    131,
    '15',
    ['Adventure', 'Drama'],
    'Two rival truck drivers share one working engine and four hundred miles of desert.',
    'Hausa',
  ),
  film(
    'Grandma Runs the Numbers',
    98,
    'PG',
    ['Comedy', 'Crime'],
    'A retired maths teacher finds a mistake in the state lottery, and tells only her bridge club.',
  ),
  film(
    'Satellite Town',
    112,
    '12A',
    ['Drama'],
    'One rooftop, one dish, and a whole street that wants to watch the final.',
    'Yoruba',
  ),
  film(
    'Second Moon Over Jos',
    124,
    'PG',
    ['Science fiction', 'Mystery'],
    'When a second moon rises over the plateau, a radio presenter is the only one who can hear it.',
  ),
  film(
    'The Quiet Goalkeeper',
    104,
    'PG',
    ['Drama', 'Sport'],
    'She hasn’t spoken since the penalty. Her new team hasn’t won since the coup.',
  ),
  film(
    'Nine Umbrellas',
    89,
    'U',
    ['Family', 'Animation'],
    'A forgotten umbrella crosses Accra in the rainy season, looking for the girl who left it behind.',
  ),
  film(
    'Auntie Versus the Robots',
    95,
    'PG',
    ['Comedy', 'Science fiction'],
    'The delivery robots have taken over the market. Nobody told Auntie she was meant to surrender.',
  ),
  film(
    'Low Tide, High Noise',
    107,
    '15',
    ['Music', 'Romance'],
    'A highlife band gets one summer on a sinking houseboat to finish the record that broke them up.',
  ),
  film(
    'Harmattan Letters',
    118,
    '12A',
    ['Romance', 'Drama'],
    'Every dusty season a letter arrives from someone who hasn’t been born yet.',
  ),
  film(
    'The Kite Thief of Badagry',
    101,
    'U',
    ['Adventure', 'Family'],
    'Someone is stealing the kites from the festival, and Bisi’s little brother is the only suspect.',
  ),
];

const LIVE_FILMS = FILMS.slice(-4);

const toMovies = (
  organizationId: string,
  mode: Mode,
  films: MovieInput[],
): MockMovie[] =>
  films.map((input, index) => ({
    ...input,
    id: `mov-${mode}-${index + 1}`,
    organizationId,
    mode,
    tmdbId: null,
    // The oldest film has finished its run.
    archivedAt:
      mode === 'test' && index === 0 ? '2026-11-30T10:00:00.000Z' : null,
  }));

export const seedMovies = (organizationId: string): MockMovie[] => [
  ...toMovies(organizationId, 'test', FILMS),
  ...toMovies(organizationId, 'live', LIVE_FILMS),
];

/** What the demo's TMDB search looks through. */
export const TMDB_MOVIES = [
  {
    releaseDate: '2026-10-09',
    movie: film(
      'Night Bus to Nowhere',
      109,
      null,
      ['Thriller'],
      'The last bus out of the city has made eleven stops. The timetable lists ten.',
      'en',
    ),
  },
  {
    releaseDate: '2025-06-20',
    movie: film(
      'The Night Librarian',
      96,
      null,
      ['Mystery', 'Family'],
      'After closing time, the overdue books start returning themselves.',
      'en',
    ),
  },
  {
    releaseDate: '2026-12-04',
    movie: film(
      'Thunder in the Choir',
      122,
      null,
      ['Music', 'Drama'],
      'A storm traps two rival church choirs in one hall with one piano.',
      'yo',
    ),
  },
  {
    releaseDate: '2024-03-15',
    movie: film(
      'Night Market Astronauts',
      91,
      null,
      ['Animation', 'Adventure'],
      'Three stallholders build a rocket out of what they couldn’t sell.',
      'en',
    ),
  },
].map((result, index) => ({ ...result, tmdbId: 900_001 + index }));
