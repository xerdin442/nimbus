'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';

const READ_EVERY_MS = 120;
/** Frames are shrunk to this, which is plenty for a QR code and quick on old phones. */
const FRAME_SIZE = 512;

export type CameraState = 'off' | 'starting' | 'on' | 'blocked' | 'missing';

/**
 * Looks for QR codes through the camera, the rear one on phones. `onRead` is called for every frame
 * with a code in it, so the same code comes many times.
 */
export const useQrCamera = (isOn: boolean, onRead: (text: string) => void) => {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'on' | 'blocked' | 'missing' | null>(null);
  const [isMirrored, setIsMirrored] = useState(false);
  const read = useEffectEvent(onRead);

  useEffect(() => {
    if (!isOn) return;
    const screen = video.current!;
    /** Changes whenever the camera stops, so a start still under way knows to give up. */
    let run = 0;
    let timer: ReturnType<typeof setTimeout>;
    let stream: MediaStream | undefined;
    let wakeLock: WakeLockSentinel | undefined;

    const stop = () => {
      run++;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      stream = undefined;
      void wakeLock?.release().catch(() => undefined);
      wakeLock = undefined;
      setState(null);
    };

    const start = async () => {
      const current = ++run;
      const isStale = () => current !== run;
      try {
        // Missing on pages that aren't served over https.
        if (!navigator.mediaDevices) throw new Error('No camera access');
        const [opened, { default: findCode }] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment', width: { ideal: 1280 } },
          }),
          import('jsqr'),
        ]);
        if (isStale()) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        // Facing the person holding it, a picture that isn't mirrored is hard to aim.
        setIsMirrored(
          opened.getVideoTracks()[0].getSettings().facingMode !== 'environment',
        );
        screen.srcObject = opened;
        await screen.play();
        if (isStale()) return;
        setState('on');

        const lock = await navigator.wakeLock
          ?.request('screen')
          .catch(() => undefined);
        if (isStale()) {
          void lock?.release().catch(() => undefined);
          return;
        }
        wakeLock = lock;

        const canvas = new OffscreenCanvas(FRAME_SIZE, FRAME_SIZE);
        const context = canvas.getContext('2d', { willReadFrequently: true })!;
        const look = () => {
          const { videoWidth: width, videoHeight: height } = screen;
          const side = Math.min(width, height);
          if (side) {
            context.drawImage(
              screen,
              (width - side) / 2,
              (height - side) / 2,
              side,
              side,
              0,
              0,
              FRAME_SIZE,
              FRAME_SIZE,
            );
            const { data } = context.getImageData(0, 0, FRAME_SIZE, FRAME_SIZE);
            const found = findCode(data, FRAME_SIZE, FRAME_SIZE, {
              inversionAttempts: 'dontInvert',
            });
            if (found?.data) read(found.data);
          }
          timer = setTimeout(look, READ_EVERY_MS);
        };
        look();
      } catch (error) {
        if (isStale()) return;
        stop();
        setState(
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'blocked'
            : 'missing',
        );
      }
    };

    // Phones take the camera away from pages in the background.
    const onVisibility = () => {
      stop();
      if (!document.hidden) void start();
    };
    void start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, [isOn]);

  const camera: CameraState = isOn ? (state ?? 'starting') : 'off';
  return { video, camera, isMirrored };
};
