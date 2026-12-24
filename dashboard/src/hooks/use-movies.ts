'use client';

import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useModeStore } from '@/lib/store';
import type { Mode, Movie } from '@/lib/types';

export const moviesKey = (mode: Mode) => ['movies', mode];
export const movieKey = (mode: Mode, id: string) => ['movie', mode, id];

export const useMovies = (archived: boolean) => {
  const mode = useModeStore((state) => state.mode);
  return useInfiniteQuery({
    queryKey: [...moviesKey(mode), archived],
    queryFn: ({ pageParam }) => api.movies.list(mode, archived, pageParam),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) =>
      meta.hasNextPage ? meta.page + 1 : undefined,
  });
};

/** Every active movie at once, for choosing one. */
export const useAllMovies = () => {
  const mode = useModeStore((state) => state.mode);
  return useQuery({
    queryKey: [...moviesKey(mode), 'all'],
    queryFn: async () => {
      const movies: Movie[] = [];
      for (let page = 1; ; page += 1) {
        const { data, meta } = await api.movies.list(mode, false, page, 100);
        movies.push(...data);
        if (!meta.hasNextPage) return movies;
      }
    },
  });
};

export const useMovie = (id: string) => {
  const mode = useModeStore((state) => state.mode);
  return useQuery({
    queryKey: movieKey(mode, id),
    queryFn: () => api.movies.get(mode, id),
  });
};

/** Puts a saved movie on every page that shows it. */
export const useKeepMovie = () => {
  const queryClient = useQueryClient();
  return (mode: Mode, movie: Movie) => {
    queryClient.setQueryData(movieKey(mode, movie.id), movie);
    return queryClient.invalidateQueries({ queryKey: moviesKey(mode) });
  };
};
