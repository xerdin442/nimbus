import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { API_ERRORS, API_GROUPS, operation, WEBHOOKS } from './docs';
import { requestSnippet, tokenize, VERIFY_SNIPPET } from './docs-code';
import { WEBHOOK_EVENTS } from './types';

const operations = API_GROUPS.flatMap((group) => group.operations);

describe('the API reference', () => {
  it('has an example for everything it sends and gets back', () => {
    expect(operations.length).toBeGreaterThan(0);
    for (const { request, success } of operations) {
      expect(request.path).not.toMatch(/[{}]|undefined/);
      expect(JSON.stringify([request.body, success.example])).not.toContain(
        '{}',
      );
    }
  });

  it('knows which calls need a secret key', () => {
    expect(operation('getSeatMap').request.keyType).toBe('publishable');
    expect(operation('createReservation').request.keyType).toBe('secret');
  });

  it('shows a paid reservation with its tickets', () => {
    expect(operation('getReservation').success.example).toMatchObject({
      data: { status: 'confirmed', tickets: [{ code: expect.any(String) }] },
    });
    expect(operation('createReservation').success.example).toMatchObject({
      data: { status: 'pending', tickets: [] },
    });
  });

  it('lists each error once', () => {
    const codes = API_ERRORS.map(({ code }) => code);
    expect(codes).toContain('seats_unavailable');
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('covers every webhook the dashboard offers', () => {
    expect(WEBHOOKS.map(({ event }) => event).sort()).toEqual(
      [...WEBHOOK_EVENTS].sort(),
    );
  });
});

describe('requestSnippet', () => {
  it('writes JavaScript that parses', () => {
    for (const { request } of operations) {
      const { js } = requestSnippet(request);
      expect(
        () => new Function('NIMBUS_PUBLISHABLE_KEY', `(async () => {${js}})`),
      ).not.toThrow();
    }
  });
});

describe('the signature check', () => {
  const secret = 'whsec_test';
  const body = '{"event":"ticket.checked_in"}';
  const sign = (at: number) =>
    `t=${at},v1=${createHmac('sha256', secret).update(`${at}.${body}`).digest('hex')}`;

  it('accepts only what Nimbus signed, recently', async () => {
    const { isFromNimbus } = await import(
      /* @vite-ignore */ `data:text/javascript,${encodeURIComponent(VERIFY_SNIPPET)}`
    );
    const now = Math.floor(Date.now() / 1000);
    expect(isFromNimbus(body, sign(now), secret)).toBe(true);
    expect(isFromNimbus(`${body} `, sign(now), secret)).toBe(false);
    expect(isFromNimbus(body, sign(now), 'whsec_other')).toBe(false);
    expect(isFromNimbus(body, sign(now - 3600), secret)).toBe(false);
    expect(isFromNimbus(body, 'nonsense', secret)).toBe(false);
  });
});

describe('tokenize', () => {
  it('keeps every character', () => {
    for (const { request } of operations) {
      for (const code of Object.values(requestSnippet(request))) {
        expect(
          tokenize(code)
            .map(({ text }) => text)
            .join(''),
        ).toBe(code);
      }
    }
  });

  it('tells names from text, and addresses from comments', () => {
    expect(tokenize('{"a": "https://x.y"} // why')).toEqual([
      { text: '{' },
      { text: '"a"', kind: 'name' },
      { text: ': ' },
      { text: '"https://x.y"', kind: 'text' },
      { text: '} ' },
      { text: '// why', kind: 'comment' },
    ]);
  });
});
