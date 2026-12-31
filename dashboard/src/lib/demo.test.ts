import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoHref, isDemo, withoutSite } from './demo';

afterEach(() => vi.unstubAllGlobals());

describe('the demo', () => {
  it('is only what’s under /demo', () => {
    expect(isDemo()).toBe(false);
    for (const [pathname, expected] of [
      ['/demo', true],
      ['/demo/movies', true],
      ['/', false],
      ['/demographics', false],
      ['/movies/demo', false],
    ]) {
      vi.stubGlobal('location', { pathname });
      expect(isDemo()).toBe(expected);
    }
  });

  it('keeps its links inside, except to the docs', () => {
    expect(demoHref('/')).toBe('/demo');
    expect(demoHref('/movies?q=a')).toBe('/demo/movies?q=a');
    expect(demoHref('/docs#webhooks')).toBe('/docs#webhooks');
    expect(demoHref('?page=2')).toBe('?page=2');
  });

  it('has the same paths as the dashboard', () => {
    expect(withoutSite('/demo/movies')).toBe('/movies');
    expect(withoutSite('/main/movies')).toBe('/movies');
    expect(withoutSite('/movies')).toBe('/movies');
    expect(withoutSite('/demo')).toBe('/');
  });
});
