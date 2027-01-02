import type { NextConfig } from "next";

// Only our own Supabase project may serve pictures through the image
// optimizer. Falls back to any Supabase host where the URL isn't set (CI's
// placeholder build).
const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  // Party link-preview images read their fonts from disk at request time.
  outputFileTracingIncludes: {
    "/events/**": ["./assets/og/**"],
  },
  // Headers every page gets. Nothing here changes how the site works for a
  // visitor; each one closes off a way another site could misuse ours.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Spuds can't be loaded inside a frame on someone else's page
          // (invisible-overlay "clickjacking").
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          // Browsers must trust the file type we declare, not guess it.
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Other sites learn only that a visitor came from getspuds.com,
          // not which party or profile they were looking at.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Location is used (onboarding, Discover); camera and microphone
          // never are.
          {
            key: "Permissions-Policy",
            value: "geolocation=(self), camera=(), microphone=(), payment=()",
          },
        ],
      },
    ];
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
    // Uploads live at paths that are never reused (a fresh id per file), so
    // an optimized copy can be kept for a month instead of being made again
    // every hour. Each remake is a billable image transformation.
    minimumCacheTTL: 31 * 24 * 3600,
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      // Only Spuds uploads (public Storage buckets), never anything else on Supabase.
      {
        protocol: "https",
        hostname: supabaseHost && supabaseHost.endsWith(".supabase.co") ? supabaseHost : "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      { protocol: "http", hostname: "127.0.0.1", pathname: "/storage/v1/object/public/**" },
      { protocol: "http", hostname: "localhost", pathname: "/storage/v1/object/public/**" },
      // Avatars also come from these two (private.is_allowed_image_url(), migration 00048):
      // generated ones on the demo accounts, and Discord's at Discord sign-in.
      { protocol: "https", hostname: "api.dicebear.com" },
      { protocol: "https", hostname: "cdn.discordapp.com" },
    ],
  },
};

export default nextConfig;
