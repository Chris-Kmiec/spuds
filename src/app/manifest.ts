import type { MetadataRoute } from "next";

/** Lets "Add to Home Screen" install Spuds as a full-screen app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Spuds — Find people to play with",
    short_name: "Spuds",
    description: "Game nights near you: find one, join it, host your own.",
    start_url: "/discover",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFFBF2",
    theme_color: "#D6335A",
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
