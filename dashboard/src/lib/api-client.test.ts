import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  handleSignedOut,
  refreshAccessToken,
  request,
  setAccessToken,
} from './api-client';

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

const fetchMock = vi.fn<typeof fetch>();
const signedOut = vi.fn();
const calls = (path: string) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path));
const headersOf = (index: number) =>
  fetchMock.mock.calls[index][1]?.headers as Record<string, string>;

/** Answers like the API: `valid` is the only accepted token; refresh hands out `next`. */
const serve = (valid: string, next: string | null) =>
  fetchMock.mockImplementation((url, init) => {
    if (String(url).endsWith('/auth/refresh')) {
      return Promise.resolve(
        next ? json(200, { data: { accessToken: next } }) : json(401),
      );
    }
    const { Authorization } = init?.headers as Record<string, string>;
    return Promise.resolve(
      Authorization === `Bearer ${valid}`
        ? json(200, { data: 'ok' })
        : json(401, { error: { code: 'Unauthorized', message: 'No' } }),
    );
  });

beforeEach(() => {
  fetchMock.mockReset();
  signedOut.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  handleSignedOut(signedOut);
  setAccessToken(null);
});

describe('request', () => {
  it('sends the token and mode, and unwraps data', async () => {
    serve('a', null);
    setAccessToken('a');

    await expect(request('/x', { mode: 'test' })).resolves.toBe('ok');
    expect(headersOf(0)).toEqual({
      Authorization: 'Bearer a',
      'X-Nimbus-Mode': 'test',
    });
  });

  it('refreshes once for requests that expire together, then retries them', async () => {
    serve('new', 'new');
    setAccessToken('old');

    await expect(
      Promise.all([request('/x'), request('/y'), request('/z')]),
    ).resolves.toEqual(['ok', 'ok', 'ok']);
    expect(calls('/auth/refresh')).toHaveLength(1);
    expect(signedOut).not.toHaveBeenCalled();
  });

  it('signs out when the refresh cookie is no longer accepted', async () => {
    serve('new', null);
    setAccessToken('old');

    await expect(request('/x')).rejects.toMatchObject({ status: 401 });
    expect(signedOut).toHaveBeenCalledOnce();
  });

  it('does not sign out because the API is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    setAccessToken('a');

    await expect(request('/x')).rejects.toMatchObject({ status: 0 });
    await expect(refreshAccessToken()).rejects.toBeInstanceOf(ApiError);
    expect(signedOut).not.toHaveBeenCalled();
  });

  it('returns a wrong password as an error instead of refreshing', async () => {
    fetchMock.mockResolvedValue(
      json(401, {
        error: { code: 'invalid_credentials', message: 'Invalid' },
      }),
    );

    await expect(
      request('/auth/login', { method: 'POST', body: {}, auth: false }),
    ).rejects.toMatchObject({ code: 'invalid_credentials' });
    expect(calls('/auth/refresh')).toHaveLength(0);
    expect(signedOut).not.toHaveBeenCalled();
  });

  it('accepts answers without a body', async () => {
    fetchMock.mockResolvedValue(json(204));
    await expect(request('/x')).resolves.toBeUndefined();
  });
});
