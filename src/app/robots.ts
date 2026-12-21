import type { MetadataRoute } from "next";

/**
 * Search engines may read the landing page and party pages (both public).
 * Everything else needs an account, so there is nothing for them to index.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/events/", "/parties"],
      disallow: ["/api/", "/auth/", "/onboarding", "/discover", "/clans", "/create", "/messages", "/notifications", "/profile", "/unsubscribe"],
    },
    sitemap: "https://getspuds.com/sitemap.xml",
  };
}
