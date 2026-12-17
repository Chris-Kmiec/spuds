/**
 * Generated party covers. A party without its own photo (or one still using
 * an old stock photo) gets a cover drawn from its type and game, so every
 * card in a feed looks different and you can tell what it is at a glance.
 */

/** True when a party has no real photo of its own. */
export function usesGeneratedCover(imageUrl: string | null | undefined) {
  return !imageUrl || imageUrl.includes("images.unsplash.com");
}

type Palette = { from: string; to: string; accent: string };

// Fixed colours: covers are pictures, so they look the same in light and
// dark mode. White text passes AA on every `from`/`to` here.
const PALETTES: Record<string, Palette[]> = {
  gaming_party: [
    { from: "#3b1f6e", to: "#7a2d8c", accent: "#ff7d99" },
    { from: "#1f2a6e", to: "#5a2d9c", accent: "#7fd0ff" },
    { from: "#4a1640", to: "#a3203f", accent: "#ffc56b" },
  ],
  board_game: [
    { from: "#0f4d42", to: "#1f7a5a", accent: "#ffd36b" },
    { from: "#3d2a14", to: "#7a4a1f", accent: "#ffb86b" },
    { from: "#14405a", to: "#1f6e7a", accent: "#9ff0c8" },
  ],
  watch_party: [
    { from: "#141c3d", to: "#2d3a7a", accent: "#ffd36b" },
    { from: "#2a1438", to: "#5a1f5a", accent: "#ff9cb2" },
    { from: "#0f2a3d", to: "#1f4d6e", accent: "#ffcf8a" },
  ],
  sports_party: [
    { from: "#7a2410", to: "#b84a1f", accent: "#ffe08a" },
    { from: "#0f3d1f", to: "#1f6e33", accent: "#ffffff" },
    { from: "#1a2a4d", to: "#8a1f2d", accent: "#ffd36b" },
  ],
};

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function coverPalette(eventType: string, seed: string): Palette {
  const set = PALETTES[eventType] ?? PALETTES.gaming_party;
  return set[hash(seed) % set.length];
}

/** The big words on a cover: the first game, else the party's title. */
export function coverHeadline(games: string[] | null | undefined, title: string) {
  const first = games?.find((g) => g && g !== "Bring your own");
  return first ?? title;
}
