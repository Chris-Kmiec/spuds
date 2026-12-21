import { headers } from "next/headers";

/**
 * The site's own address, for links that leave the app (calendar entries).
 * Always getspuds.com in production; the current host anywhere else.
 */
export async function siteOrigin() {
  if (process.env.VERCEL_ENV === "production") return "https://getspuds.com";
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}
