import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
// Headings: a geometric sans with some warmth; Inter for everything else.
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["600", "700", "800"],
});

export const metadata: Metadata = {
  // Link previews need absolute URLs; previews of preview deploys point at
  // that deploy so they can be checked before going live.
  metadataBase: new URL(
    process.env.VERCEL_ENV === "production"
      ? "https://getspuds.com"
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000"
  ),
  title: { default: "Spuds — Find your player two", template: "%s · Spuds" },
  description:
    "Spuds helps gamers build real-world friendships through shared gaming experiences. Discover gaming parties near you, join clans, and host your own.",
  // Home-screen installs open full-screen, like a native app.
  appleWebApp: { capable: true, title: "Spuds", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fffbf2" },
    { media: "(prefers-color-scheme: dark)", color: "#141012" },
  ],
  width: "device-width",
  initialScale: 1,
  // Without this, iOS reports every env(safe-area-inset-*) as 0, so the
  // nav and action bars can't clear the home indicator.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${jakarta.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
