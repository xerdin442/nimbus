/** Where to go after signing in. Only paths in this app: `next` comes from the URL. */
export const safeNextPath = (next: string | null | undefined): string => {
  if (!next?.startsWith('/')) return '/';
  const base = 'http://dashboard.invalid';
  const url = URL.parse(next, base);
  return url?.origin === base ? `${url.pathname}${url.search}` : '/';
};
