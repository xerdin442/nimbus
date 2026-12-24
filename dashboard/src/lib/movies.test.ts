import { describe, expect, it } from 'vitest';
import { formatRuntime, languageName } from './movies';
import { movieSchema, parseGenres } from './schema';

const valid = {
  title: 'Salt Road',
  runtimeMinutes: '131',
  rating: '',
  language: '',
  genres: '',
  synopsis: '',
  posterUrl: '',
  trailerUrl: '',
};
const accepts = (changes: Partial<typeof valid>) =>
  movieSchema.safeParse({ ...valid, ...changes }).success;

describe('movies', () => {
  it('writes running times the way posters do', () => {
    expect([134, 60, 45].map(formatRuntime)).toEqual(['2h 14m', '1h', '45m']);
  });

  it('names language codes and leaves names alone', () => {
    expect(['en', 'yo', 'Pidgin'].map(languageName)).toEqual([
      'English',
      'Yoruba',
      'Pidgin',
    ]);
  });

  it('splits genres, dropping blanks and repeats', () => {
    expect(parseGenres(' Drama, ,Crime,Drama ')).toEqual(['Drama', 'Crime']);
  });

  it('holds the form to the API’s limits', () => {
    expect(accepts({})).toBe(true);
    expect(accepts({ title: ' ' })).toBe(false);
    for (const runtimeMinutes of ['', '0', '601', '90.5', 'two hours']) {
      expect(accepts({ runtimeMinutes })).toBe(false);
    }
    expect(accepts({ genres: 'a,b,c,d,e,f,g,h,i,j,k' })).toBe(false);
    expect(accepts({ posterUrl: 'https://example.com/a.jpg' })).toBe(true);
    for (const posterUrl of [
      'http://example.com/a.jpg',
      'a.jpg',
      'https://a',
    ]) {
      expect(accepts({ posterUrl })).toBe(false);
    }
  });
});
