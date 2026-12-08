import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  allowedDevOrigins: ['127.0.0.1'],
  partialPrefetching: true,
  async redirects() {
    // D-29: the DJ's Settings tab became Details; keep old bookmarks working.
    return [
      { source: '/dj/:eventId/settings', destination: '/dj/:eventId/details', permanent: true },
      { source: '/dj/:eventId/settings/:path*', destination: '/dj/:eventId/details/:path*', permanent: true },
      // Doc 03 option D: Planning is sub-tabs; the bare section URL opens the first one.
      { source: '/dj/:eventId/planning', destination: '/dj/:eventId/planning/run-of-show', permanent: false },
    ]
  },
  experimental: {
    serverActions: {
      // Default is 1MB; real floorplan photos/screenshots routinely run 2-8MB.
      bodySizeLimit: '8mb',
    },
  },
};

export default nextConfig;
