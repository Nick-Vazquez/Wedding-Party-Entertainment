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
