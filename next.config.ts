import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Party link-preview images read their fonts from disk at request time.
  outputFileTracingIncludes: {
    "/events/**": ["./assets/og/**"],
  },
  // Communities were renamed Clans (2026-12); keep old links working.
  async redirects() {
    return [
      { source: "/communities", destination: "/clans", permanent: true },
      // The host dashboard moved from Create to Profile (2026-12).
      {
        source: "/create/manage",
        destination: "/profile/hosting",
        permanent: true,
      },
      {
        source: "/communities/:path*",
        destination: "/clans/:path*",
        permanent: true,
      },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "*.supabase.co" },
      { protocol: "http", hostname: "127.0.0.1" },
      { protocol: "http", hostname: "localhost" },
    ],
  },
};

export default nextConfig;
