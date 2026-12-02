import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  allowedDevOrigins: ['127.0.0.1'],
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // Default is 1MB; real floorplan photos/screenshots routinely run 2-8MB.
      bodySizeLimit: '8mb',
    },
  },
};

export default nextConfig;
