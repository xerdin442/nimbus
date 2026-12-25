import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  env: {
    // Always defined, so the build can drop the sample data when it is off.
    NEXT_PUBLIC_MOCK_API: process.env.NEXT_PUBLIC_MOCK_API ?? 'false',
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
