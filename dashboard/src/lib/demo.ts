export const DEMO_PATH = '/demo';

/** The folder under src/app/[site] that a page is built for. next.config.ts keeps `main` out of URLs. */
export type Site = 'main' | 'demo';
export const SITES: Site[] = ['main', 'demo'];

const SITE_PREFIX = /^\/(main|demo)(?=\/|$)/;

/** Whether this browser is on a demo page, where the sample data stands in for the API. */
export const isDemo = (): boolean =>
  typeof location !== 'undefined' &&
  SITE_PREFIX.exec(location.pathname)?.[1] === 'demo';

/** A path the way the code writes it, the same in the demo as outside it. */
export const withoutSite = (pathname: string): string =>
  pathname.replace(SITE_PREFIX, '') || '/';

/** Where a path leads from the demo. The API docs have no demo of their own. */
export const demoHref = (href: string): string =>
  !href.startsWith('/') || isDocs(href)
    ? href
    : `${DEMO_PATH}${href === '/' ? '' : href}`;

export const isDocs = (href: string): boolean =>
  /^\/docs(?=[/#?]|$)/.test(href);
