import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  reactStrictMode: true,
  // Allow dev assets/HMR from mobile devices + tunnels (ngrok) when running `next dev`.
  // This avoids the warning:
  // "Cross origin request detected ... you will need to explicitly configure allowedDevOrigins"
  allowedDevOrigins: [
    "http://localhost:3000",
    "http://0.0.0.0:3000",
    "http://127.0.0.1:3000",
    "http://192.168.0.245:3000",
    "http://192.168.0.245",
    "https://*.ngrok-free.app",
    "https://*.ngrok.app",
    "https://*.ngrok.io",
  ],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cryptologos.cc',
      },
      {
        protocol: 'https',
        hostname: 'www.dextools.io',
      },
    ],
  },
};

export default nextConfig;
