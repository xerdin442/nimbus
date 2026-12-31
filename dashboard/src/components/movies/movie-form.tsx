'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useLeaveGuard } from '@/hooks/use-leave-guard';
import { useKeepMovie } from '@/hooks/use-movies';
import { useRouter } from '@/hooks/use-navigation';
import { useSession } from '@/hooks/use-session';
import { canManage } from '@/lib/access';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatRuntime } from '@/lib/movies';
import {
  isWebAddress,
  movieSchema,
  parseGenres,
  type MovieForm as Values,
} from '@/lib/schema';
import { useModeStore } from '@/lib/store';
import type { Movie, MovieInput } from '@/lib/types';
import { MovieLoader } from './movie-loader';
import { Poster } from './poster';
import { TmdbDialog } from './tmdb-dialog';

const toValues = (movie?: Movie): Values => ({
  title: movie?.title ?? '',
  runtimeMinutes: movie ? String(movie.runtimeMinutes) : '',
  rating: movie?.rating ?? '',
  language: movie?.language ?? '',
  genres: movie?.genres.join(', ') ?? '',
  synopsis: movie?.synopsis ?? '',
  posterUrl: movie?.posterUrl ?? '',
  trailerUrl: movie?.trailerUrl ?? '',
});

const toInput = (values: Values): MovieInput => ({
  title: values.title,
  runtimeMinutes: Number(values.runtimeMinutes),
  genres: parseGenres(values.genres),
  rating: values.rating || null,
  language: values.language || null,
  synopsis: values.synopsis || null,
  posterUrl: values.posterUrl || null,
  trailerUrl: values.trailerUrl || null,
});

function MovieForm({ movie }: { movie?: Movie }) {
  const mode = useModeStore((state) => state.mode);
  const keepMovie = useKeepMovie();
  const router = useRouter();
  const [brokenPoster, setBrokenPoster] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(movieSchema),
    defaultValues: toValues(movie),
  });
  const { errors, isSubmitting, isDirty, isSubmitSuccessful } = form.formState;
  useLeaveGuard(isDirty && !isSubmitSuccessful);

  const [title, posterUrl, runtime] = useWatch({
    control: form.control,
    name: ['title', 'posterUrl', 'runtimeMinutes'],
  });
  const minutes = Number(runtime);

  const submit = form.handleSubmit(async (values) => {
    try {
      const input = toInput(values);
      const saved = movie
        ? await api.movies.update(mode, movie.id, input)
        : await api.movies.create(mode, input);
      await keepMovie(mode, saved);
      toast.success(movie ? 'Movie saved' : `${saved.title} added`);
      router.push(`/movies/${saved.id}`);
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <div className="grid items-start gap-8 md:grid-cols-[minmax(12rem,20rem)_minmax(0,1fr)] md:gap-14">
      <Poster
        title={title.trim() || 'Your movie'}
        url={isWebAddress(posterUrl.trim()) ? posterUrl.trim() : null}
        onBroken={setBrokenPoster}
        className="w-36 md:sticky md:top-6 md:w-full"
      />
      <form onSubmit={submit} noValidate className="grid max-w-xl gap-5">
        <Field label="Title" error={errors.title?.message}>
          <Input {...form.register('title')} />
        </Field>
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <Field
            label="Running time in minutes"
            hint={
              Number.isInteger(minutes) && minutes >= 60
                ? formatRuntime(minutes)
                : undefined
            }
            error={errors.runtimeMinutes?.message}
          >
            <Input inputMode="numeric" {...form.register('runtimeMinutes')} />
          </Field>
          <Field
            label="Age rating (optional)"
            hint="Such as PG-13, 15 or 18"
            error={errors.rating?.message}
          >
            <Input {...form.register('rating')} />
          </Field>
          <Field label="Language (optional)" error={errors.language?.message}>
            <Input {...form.register('language')} />
          </Field>
          <Field
            label="Genres (optional)"
            hint="Separate them with commas"
            error={errors.genres?.message}
          >
            <Input {...form.register('genres')} />
          </Field>
        </div>
        <Field label="Synopsis (optional)" error={errors.synopsis?.message}>
          <Textarea {...form.register('synopsis')} />
        </Field>
        <Field
          label="Poster image address (optional)"
          hint={
            brokenPoster && brokenPoster === posterUrl.trim()
              ? 'No image loaded from that address. Check that it opens a picture, not a page.'
              : 'Without one, we draw a poster from the title.'
          }
          error={errors.posterUrl?.message}
        >
          <Input
            type="url"
            placeholder="https://"
            {...form.register('posterUrl')}
          />
        </Field>
        <Field
          label="Trailer address (optional)"
          error={errors.trailerUrl?.message}
        >
          <Input
            type="url"
            placeholder="https://"
            {...form.register('trailerUrl')}
          />
        </Field>
        <FormError message={errors.root?.message} />
        <LoadingButton
          type="submit"
          className="justify-self-start"
          loading={isSubmitting}
        >
          {movie ? 'Save movie' : 'Add movie'}
        </LoadingButton>
      </form>
    </div>
  );
}

function FormPage({
  title,
  back,
  aside,
  children,
}: {
  title: string;
  back: { label: string; href: string };
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  if (!session?.organization) return null;

  return (
    <div className="grid gap-10">
      <header className="grid gap-5">
        <TextLink href={back.href} className="justify-self-start text-sm">
          {back.label}
        </TextLink>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">
            {title}
          </h1>
          {canManage(session.organization) && aside}
        </div>
      </header>
      {canManage(session.organization) ? (
        children
      ) : (
        <p>Only owners and managers can change movies.</p>
      )}
    </div>
  );
}

export function NewMovie() {
  return (
    <FormPage
      title="Add a movie"
      back={{ label: 'All movies', href: '/movies' }}
      aside={
        <TmdbDialog
          trigger={<Button variant="outline">Import from TMDB</Button>}
        />
      }
    >
      <MovieForm />
    </FormPage>
  );
}

export function EditMovie({ id }: { id: string }) {
  return (
    <FormPage
      title="Edit movie"
      back={{ label: 'Back to the movie', href: `/movies/${id}` }}
    >
      <MovieLoader id={id}>
        {(movie) => <MovieForm key={movie.id} movie={movie} />}
      </MovieLoader>
    </FormPage>
  );
}
