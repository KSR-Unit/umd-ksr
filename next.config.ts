import os from 'node:os';
import type { NextConfig } from 'next';

function getLocalLanIps(): string[] {
  const ips = new Set<string>(['localhost', '127.0.0.1']);
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const net of entries || []) {
      if (net.family === 'IPv4' && !net.internal && net.address) {
        ips.add(net.address);
      }
    }
  }
  return Array.from(ips);
}

const nextConfig: NextConfig = {
  allowedDevOrigins: getLocalLanIps(),
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value:
              "frame-ancestors 'self' https://script.google.com https://*.googleusercontent.com https://*.google.com;",
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self)' },
        ],
      },
    ];
  },
};

export default nextConfig;
