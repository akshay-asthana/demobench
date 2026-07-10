import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,

  transpilePackages: [
    '@demobench/database',
    '@demobench/models',
    '@demobench/renderer',
    '@demobench/runner',
    '@demobench/shared',
    '@demobench/ui',
    '@demobench/utils',
  ],

  /**
   * better-sqlite3 is a native addon. Bundling it produces a broken binary, so
   * it must stay external and be `require`d at runtime from node_modules.
   */
  serverExternalPackages: ['better-sqlite3'],

  experimental: {
    serverActions: { bodySizeLimit: '8mb' },
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
    ];
  },
};

export default nextConfig;
