import { timingSafeEqual } from "node:crypto";

/** Compares a presented secret with the real one without leaking, through
 *  how long it takes, how much of it was right. */
export function sameSecret(presented: string | null | undefined, expected: string) {
  if (!presented) return false;
  const a = Buffer.from(presented);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const SITE = "https://getspuds.com";

/**
 * A link that is safe to put in an email from Spuds: always on getspuds.com.
 * Accepts a full getspuds.com URL or a path; anything else becomes the home
 * page, so a forged payload can't turn our email into someone else's link.
 */
export function spudsLink(link: string | null | undefined) {
  if (!link) return SITE;
  try {
    const url = new URL(link, SITE);
    if (url.origin !== SITE) return SITE;
    return url.toString();
  } catch {
    return SITE;
  }
}
