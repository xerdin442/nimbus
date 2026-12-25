import { describe, expect, it } from 'vitest';
import { parseTicket, verdictFor } from './tickets';
import type { ScannedTicket } from './types';

const ticket: ScannedTicket = {
  id: 't1',
  code: 'T6MHYK2WPZ',
  seat: { rowLabel: 'F', number: 7, type: 'standard' },
  reservationCode: 'WGKEDVGQ',
  customerName: null,
  movieTitle: 'Harmattan Letters',
  screenName: 'Screen 1',
  startsAt: '2026-12-25T18:30:00.000Z',
  checkedInAt: '2026-12-25T18:02:00.000Z',
};
const at = { mode: 'live', timeZone: 'Africa/Lagos' } as const;

describe('parseTicket', () => {
  it('takes QR codes and typed codes, however they are spaced', () => {
    expect(parseTicket(' tk1.live.abc.def\n')).toEqual({
      token: 'tk1.live.abc.def',
    });
    expect(parseTicket('t6mhy-k2w pz')).toEqual({ code: 'T6MHYK2WPZ' });
  });

  it('turns away anything else', () => {
    for (const text of ['', 'https://example.com', 'WGKEDVGQ', 'T6MHYK2WP0']) {
      expect(parseTicket(text)).toBeNull();
    }
    expect(parseTicket(`tk1.${'a'.repeat(300)}`)).toBeNull();
  });
});

describe('verdictFor', () => {
  it('says the times by the cinema’s own clock', () => {
    expect(verdictFor({ result: 'already_used', ticket }, at).detail).toContain(
      '19:02',
    );
    expect(verdictFor({ result: 'too_early', ticket }, at).detail).toContain(
      '18:30',
    );
    expect(verdictFor({ result: 'not_today', ticket }, at).detail).toContain(
      '25 Dec, 19:30',
    );
  });

  it('only sends staff to live mode from test mode', () => {
    expect(verdictFor({ result: 'wrong_mode' }, at).tone).toBe('stop');
    expect(
      verdictFor({ result: 'wrong_mode' }, { ...at, mode: 'test' }).detail,
    ).toContain('live mode');
  });
});
