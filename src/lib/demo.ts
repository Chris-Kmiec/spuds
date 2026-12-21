/**
 * The demo parties switch (migration 00042): show them, label them
 * "Example", or hide them from browsing. Pure helpers; the setting itself is
 * read in src/lib/demo-mode.ts.
 */
export type DemoMode = "show" | "label" | "hide";

export function parseDemoMode(value: string | null | undefined): DemoMode {
  return value === "label" || value === "hide" ? value : "show";
}

/** Demo accounts have ids starting a0000000- (supabase/seed.sql). */
export function isDemoAccount(userId: string | null | undefined) {
  return !!userId && userId.startsWith("a0000000-");
}

/**
 * Should browsing screens (Discover, the map, clan pages, the public list)
 * leave demo parties out for this viewer? Only in "hide" mode, and never for
 * the demo accounts themselves: they are how Spuds is shown to people and
 * how the production tests sign in, and they exist only inside the demo.
 */
export function hidesDemoParties(mode: DemoMode, viewerId: string | null | undefined) {
  return mode === "hide" && !isDemoAccount(viewerId);
}

/** Should a demo party carry the "Example" label? Whenever it isn't plain "show". */
export function labelsDemoParties(mode: DemoMode) {
  return mode !== "show";
}
