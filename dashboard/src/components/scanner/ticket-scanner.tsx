'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, CameraOff, Volume2, VolumeX } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from '@/components/shared/icon-button';
import { Field } from '@/components/shared/field';
import { LoadError } from '@/components/shared/load-error';
import { LoadingButton } from '@/components/shared/loading-button';
import { LocationSelect } from '@/components/shared/location-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useLocations } from '@/hooks/use-locations';
import { type CameraState, useQrCamera } from '@/hooks/use-qr-camera';
import { reservationsKey } from '@/hooks/use-reservations';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { signal } from '@/lib/scan-signals';
import { useCounterStore, useModeStore } from '@/lib/store';
import { parseTicket, type Verdict, verdictFor } from '@/lib/tickets';
import type { Location, Mode, ScannedTicket } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ScanLog } from './scan-log';
import { VerdictScreen } from './verdict-screen';

const DemoTickets =
  process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? dynamic(() => import('./demo-tickets'))
    : null;

/** With the camera on, good news clears itself so the next ticket can be aimed. */
const GO_SHOWS_MS = 2600;
/** A code has to leave the picture for this long before it counts as shown again. */
const GONE_AFTER_MS = 2000;

export interface Scan {
  id: number;
  at: number;
  text: string;
  verdict: Verdict;
  ticket?: ScannedTicket;
  /** It never got an answer, so it can be tried again. */
  failed?: boolean;
}

const CAMERA_NOTES: Partial<Record<CameraState, string>> = {
  starting: 'Starting the camera',
  blocked:
    'The camera is blocked. Allow it in your browser’s settings for this site, or type the code.',
  missing: 'No camera could be opened. Type the code instead.',
};

/** Corners that close in on a ticket while it's checked. */
function Viewfinder({ isChecking }: { isChecking: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute top-1/2 left-1/2 size-[min(62%,16rem)] -translate-1/2 transition-transform duration-200 sm:size-72',
        isChecking && 'scale-85',
      )}
    >
      {[
        'top-0 left-0 rounded-tl-2xl border-t-4 border-l-4',
        'top-0 right-0 rounded-tr-2xl border-t-4 border-r-4',
        'bottom-0 left-0 rounded-bl-2xl border-b-4 border-l-4',
        'right-0 bottom-0 rounded-br-2xl border-r-4 border-b-4',
      ].map((corner) => (
        <span
          key={corner}
          className={cn('absolute size-12 border-tungsten', corner)}
        />
      ))}
    </div>
  );
}

function Door({ location, mode }: { location: Location; mode: Mode }) {
  const { id: locationId, timezone: timeZone } = location;
  const queryClient = useQueryClient();
  const { isMuted, setMuted } = useCounterStore();
  const [scans, setScans] = useState<Scan[]>([]);
  const [shown, setShown] = useState<Scan | null>(null);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const lastRead = useRef({ text: '', at: 0 });

  const finish = (scan: Omit<Scan, 'id' | 'at'>) => {
    const at = Date.now();
    const done = { ...scan, at, id: at };
    setShown(done);
    setError(undefined);
    if (!scan.failed) setScans((all) => [done, ...all]);
    if (!isMuted) signal(scan.verdict.tone);
  };

  const check = useMutation({
    mutationFn: async (words: string) => {
      const ticket = parseTicket(words);
      return ticket
        ? api.tickets.scan(mode, { ...ticket, locationId })
        : ({ result: 'invalid' } as const);
    },
    onSuccess: (outcome, words) => {
      finish({
        text: words,
        verdict: verdictFor(outcome, { mode, timeZone }),
        ticket: 'ticket' in outcome ? outcome.ticket : undefined,
      });
      if (outcome.result === 'valid') {
        void queryClient.invalidateQueries({ queryKey: reservationsKey(mode) });
      }
    },
    onError: (failure, words) =>
      finish({
        text: words,
        verdict: {
          tone: 'wait',
          title: 'Not checked',
          detail: errorMessage(failure),
        },
        failed: true,
      }),
  });

  const isBusy = check.isPending;
  // Anything but good news waits for staff, so it can't slip by while the queue moves.
  const isHeld = shown !== null && shown.verdict.tone !== 'go';

  const { video, camera, isMirrored } = useQrCamera(isCameraOn, (words) => {
    const at = Date.now();
    const last = lastRead.current;
    if (words === last.text && at - last.at < GONE_AFTER_MS) {
      last.at = at;
      return;
    }
    if (isBusy || isHeld) return;
    lastRead.current = { text: words, at };
    check.mutate(words);
  });

  // Phones and tablets open straight into the camera. Computers start with the code.
  useEffect(() => {
    if (!matchMedia('(pointer: coarse)').matches) {
      input.current?.focus();
      return;
    }
    let isGone = false;
    void navigator.mediaDevices?.enumerateDevices().then((devices) => {
      if (!isGone && devices.some(({ kind }) => kind === 'videoinput')) {
        setIsCameraOn(true);
      }
    });
    return () => {
      isGone = true;
    };
  }, []);

  useEffect(() => {
    if (!shown) return;
    const close = () => setShown(null);
    const onKey = ({ key }: KeyboardEvent) => key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    const timer =
      camera === 'on' && shown.verdict.tone === 'go'
        ? setTimeout(close, GO_SHOWS_MS)
        : undefined;
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(timer);
    };
  }, [shown, camera]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    if (!parseTicket(text)) {
      setError('Ticket codes are 10 letters and numbers.');
      return;
    }
    setText('');
    // On a phone the keyboard would cover the answer.
    if (matchMedia('(pointer: coarse)').matches) input.current?.blur();
    check.mutate(text);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <section
          aria-label="Scanner"
          aria-busy={isBusy}
          className={cn(
            'relative h-[min(56dvh,27rem)] overflow-hidden rounded-xl sm:h-[34rem]',
            camera === 'on' ? 'bg-black' : 'bg-card',
          )}
        >
          <video
            ref={video}
            muted
            playsInline
            aria-label="What the camera sees"
            className={cn(
              'size-full object-cover',
              camera !== 'on' && 'invisible',
              isMirrored && '-scale-x-100',
            )}
          />
          <Viewfinder isChecking={isBusy} />
          {camera !== 'on' && (
            <div className="absolute inset-0 grid place-content-center justify-items-center gap-4 p-6 text-center">
              <p
                role="status"
                className="max-w-[22ch] text-lg text-balance text-muted-foreground"
              >
                {CAMERA_NOTES[camera] ?? 'Ready for the next ticket'}
              </p>
              {camera === 'off' && (
                <Button variant="outline" onClick={() => setIsCameraOn(true)}>
                  <Camera />
                  Use the camera
                </Button>
              )}
            </div>
          )}
          <div className="absolute top-3 right-3 flex gap-2">
            {isCameraOn && (
              <IconButton
                variant="secondary"
                size="icon"
                className="size-11"
                label="Turn the camera off"
                onClick={() => setIsCameraOn(false)}
              >
                <CameraOff />
              </IconButton>
            )}
            <IconButton
              variant="secondary"
              size="icon"
              className="size-11"
              label="Sound"
              aria-pressed={!isMuted}
              onClick={() => setMuted(!isMuted)}
            >
              {isMuted ? <VolumeX /> : <Volume2 />}
            </IconButton>
          </div>
          {shown && (
            <VerdictScreen
              key={shown.id}
              verdict={shown.verdict}
              ticket={shown.ticket}
              timeZone={timeZone}
              onDone={() => {
                setShown(null);
                if (camera !== 'on') input.current?.focus();
              }}
              onRetry={
                shown.failed
                  ? () => {
                      setShown(null);
                      check.mutate(shown.text);
                    }
                  : undefined
              }
            />
          )}
        </section>
        <form onSubmit={submit} className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <Field
              label="Ticket code"
              hint={
                <>
                  It’s under the QR code.
                  <span className="pointer-coarse:hidden">
                    {' '}
                    Handheld scanners work here too.
                  </span>
                </>
              }
              error={error}
            >
              <Input
                ref={input}
                value={text}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                enterKeyHint="go"
                className="h-12 text-lg tracking-wide uppercase"
                onChange={(event) => {
                  setText(event.target.value);
                  setError(undefined);
                }}
              />
            </Field>
          </div>
          <LoadingButton
            type="submit"
            loading={isBusy}
            className="mt-6.5 h-12 px-5"
          >
            Check
          </LoadingButton>
        </form>
        {DemoTickets && (
          <DemoTickets
            mode={mode}
            locationId={locationId}
            isBusy={isBusy}
            onTry={(words) => check.mutate(words)}
          />
        )}
      </div>
      <ScanLog scans={scans} timeZone={timeZone} />
    </div>
  );
}

export function TicketScanner() {
  const mode = useModeStore((state) => state.mode);
  const { locationId, setLocationId } = useCounterStore();
  const { data: locations, error, refetch } = useLocations(false);
  const location =
    locations?.find(({ id }) => id === locationId) ?? locations?.[0];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="unsqueeze type-heading text-4xl sm:text-6xl">
          Ticket scanner
        </h1>
        {location && locations!.length > 1 && (
          <LocationSelect
            locations={locations!}
            value={location.id}
            onChange={setLocationId}
          />
        )}
      </header>
      {location ? (
        <Door key={`${mode} ${location.id}`} location={location} mode={mode} />
      ) : locations ? (
        <p className="text-lg text-muted-foreground">
          There are no locations to scan at yet.
        </p>
      ) : error ? (
        <LoadError
          what="Your locations"
          error={error}
          onRetry={() => void refetch()}
        />
      ) : (
        <Skeleton aria-busy className="h-[34rem]" />
      )}
    </div>
  );
}
