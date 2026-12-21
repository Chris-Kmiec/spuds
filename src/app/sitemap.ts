import type { MetadataRoute } from "next";

/** The pages worth finding from a search: the front door and the way in. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://getspuds.com";
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/parties`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/signup`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/login`, changeFrequency: "monthly", priority: 0.3 },
  ];
}
