import type { MetadataRoute } from "next";

/** Lets "Add to Home Screen" install Spuds as a full-screen app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Spuds — Find your player two",
    short_name: "Spuds",
    description: "Local gaming parties, communities, and your next player two.",
    start_url: "/discover",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFFBF2",
    theme_color: "#FF6B8A",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
