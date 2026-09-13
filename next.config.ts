import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.ytimg.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'storage.googleapis.com',
        pathname: '/**',
      },
    ],
  },
  // Legacy routes, all folded into /workspace. No in-app links point here.
  async redirects() {
    return [
      { source: '/dashboard', destination: '/workspace?tab=selection', permanent: false },
      {
        source: '/create',
        has: [{ type: 'query', key: 'tab', value: 'generate' }],
        destination: '/workspace?tab=write',
        permanent: false,
      },
      { source: '/create', destination: '/workspace?tab=chat', permanent: false },
      { source: '/chat', destination: '/workspace?tab=chat', permanent: false },
      { source: '/generate', destination: '/workspace?tab=write', permanent: false },
    ];
  },
};

export default nextConfig;
