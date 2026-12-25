import { formatMoment } from './schedule';
import { timeIn } from './time-zones';
import type { Mode, ScanInput, ScanOutcome } from './types';

/** Doors open this long before a showing starts, as the API has it. */
export const DOORS_BEFORE_MS = 60 * 60_000;
/** Ten letters and digits, none easily misread. */
const CODE = /^[2-9A-HJKMNP-TV-Z]{10}$/;
const TOKEN = /^tk1\.\S{1,190}$/;

/** What a camera read or someone typed, or null when it can't be one of our tickets. */
export const parseTicket = (
  text: string,
): Pick<ScanInput, 'token' | 'code'> | null => {
  const words = text.trim();
  // Handheld scanners type out the whole QR code.
  if (TOKEN.test(words)) return { token: words };
  const code = words.replace(/[\s-]/g, '').toUpperCase();
  return CODE.test(code) ? { code } : null;
};

/** `go` lets someone in, `wait` is an honest mix-up to sort out, `stop` turns them away. */
export type Tone = 'go' | 'wait' | 'stop';

export interface Verdict {
  tone: Tone;
  title: string;
  /** What to tell the person at the door. */
  detail?: string;
  /** Stamped across the ticket when it isn't let in. */
  stamp?: string;
}

export const verdictFor = (
  { result, ticket }: ScanOutcome,
  { mode, timeZone }: { mode: Mode; timeZone: string },
): Verdict => {
  const showing = ticket && formatMoment(timeZone, ticket.startsAt);
  switch (result) {
    case 'valid':
      return { tone: 'go', title: 'Let them in' };
    case 'already_used':
      return {
        tone: 'stop',
        title: 'Already used',
        detail: `Someone came in with this ticket at ${timeIn(timeZone, new Date(ticket!.checkedInAt!))}.`,
        stamp: 'Used',
      };
    case 'too_early':
      return {
        tone: 'wait',
        title: 'Too early',
        detail: `Doors open at ${timeIn(timeZone, new Date(Date.parse(ticket!.startsAt) - DOORS_BEFORE_MS))}.`,
        stamp: 'Early',
      };
    case 'not_today':
      return {
        tone: 'wait',
        title: 'Another day',
        detail: `This ticket is for ${showing}.`,
        stamp: 'Not today',
      };
    case 'wrong_location':
      return {
        tone: 'wait',
        title: 'Another location',
        detail: 'This ticket is for one of your other locations.',
        stamp: 'Not here',
      };
    case 'showtime_ended':
      return {
        tone: 'stop',
        title: 'It’s over',
        detail: `This ticket was for ${showing}.`,
        stamp: 'Ended',
      };
    case 'void':
      return {
        tone: 'stop',
        title: 'Not valid',
        detail: 'It was refunded, or the showing was cancelled.',
        stamp: 'Void',
      };
    case 'wrong_mode':
      return mode === 'live'
        ? {
            tone: 'stop',
            title: 'A test ticket',
            detail: 'It was made for practice, so it can’t let anyone in.',
          }
        : {
            tone: 'wait',
            title: 'A real ticket',
            detail: 'Switch to live mode, then scan it again.',
          };
    case 'invalid':
      return {
        tone: 'stop',
        title: 'Unknown ticket',
        detail: 'This code isn’t on any ticket you’ve sold.',
      };
  }
};
