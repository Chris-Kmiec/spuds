import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/signup",
  "/auth",
  "/unsubscribe", // reached from an email link, so no session exists
  "/api", // machine-to-machine routes authenticate with their own secrets
  "/manifest.webmanifest", // fetched by the browser for "Add to Home Screen"
  "/terms", // the legal and safety pages are for everyone
  "/privacy",
  "/safety",
  "/guidelines",
  "/parties", // the public list of what's on
  "/goodbye", // shown right after deleting an account, when no session exists
  "/robots.txt", // search engines; without this they were sent to the login page
  "/sitemap.xml",
];

// A party page and its link-preview image are how Spuds spreads: links get
// pasted into Discord and group chats, where neither the crawler nor most
// friends are signed in. /events/:id/edit stays private.
const PUBLIC_PARTY = /^\/events\/[^/]+(\/opengraph-image[^/]*)?$/;

function isPublic(pathname: string) {
  return (
    PUBLIC_PARTY.test(pathname) ||
    PUBLIC_PATHS.some(
      (p) => pathname === p || (p !== "/" && pathname.startsWith(p + "/"))
    )
  );
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return response;

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[]
      ) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Refresh the session (required for SSR auth) and gate private routes.
  // getClaims() checks the access token's signature here, against the
  // project's public signing key (fetched once and kept for ten minutes),
  // instead of asking the Auth server on every request as getUser() did.
  // An expired token is still refreshed first, and the new cookies go out
  // on the response. A session revoked elsewhere stays valid here until
  // its token expires (an hour); see getUserId() in lib/supabase/server.ts.
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims.sub ? claims.claims : null;

  if (!user && !isPublic(request.nextUrl.pathname)) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(redirect);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_vercel|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
