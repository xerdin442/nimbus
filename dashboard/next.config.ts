import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Every page is built twice from src/app/[site]: for the dashboard and for its demo at /demo.
  redirects: () =>
    Promise.resolve([
      { source: '/main/:path*', destination: '/:path*', permanent: false },
    ]),
  rewrites: () =>
    Promise.resolve([
      { source: '/', destination: '/main' },
      { source: '/:path((?!demo(?:/|$)).*)', destination: '/main/:path' },
    ]),
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
