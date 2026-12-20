# Spuds visual system

Warm, social, trustworthy — Airbnb warmth, not a sticker sheet. Cream canvas,
ink text, color only where it means something.

## Color = meaning

| Color | Tailwind | Allowed uses | Never |
| --- | --- | --- | --- |
| Spuds Pink | `spud-*` | Interactive only: primary buttons, links, active nav, selected chips, focus rings | Decorating categories, badges, headings |
| Sprout Green | `sprout-*` | Positive status only: "Free", "You're going", verified, published, capacity healthy | Buttons, decoration |
| Amber | `amber-*` | Star ratings only | Anything else |
| Red | `red-*` | Errors and destructive actions only | Anything else |
| Cream | `cream-*` | Page backgrounds (`cream-50`), soft fills (`cream-100/200`) | Text, badges |
| Surface | `surface` | Cards, sheets, bars, inputs (white in light, near-black in dark). Never `bg-white`. | — |
| Soil | `soil-*` | All text and neutral UI (borders, muted badges) | — |

If everything is colored, color stops communicating. Default to neutral.

## Icons

- **One system: lucide.** Two sizes only — `size-4` inline/metadata, `size-5` feature rows.
- **No emoji in UI chrome**: headers, buttons, badges, labels, nav, list rows.
- Emoji are allowed in exactly two places:
  1. **Empty states / confirmation moments** — prefer `<Mascot />` (Spud, `components/brand.tsx`); a single large emoji is still allowed as illustration.
  2. **Reputation badges** (🌱🎮🏆🔥) — they are product content from the spec, not chrome.
- A single 👋 in a personal greeting is copy, not chrome. Everything else: no.

## Brand

- **Logo mark** (`<SpudMark />`): an upright potato with a small dimple on its right side, in a gaming headset, eyes only. One colour (`currentColor`) with real cut-outs: pink (`text-spud-400`) on cream, white on pink, pink on dark. It's the app icon, favicon, header and link-preview mark. No face expressions on the mark; it stays neutral so it fits every context.
- **Logo** (`<Logo />`) = mark + lowercase "spuds" in the display face, ink coloured (pink stays reserved for things you can tap). Use it, never the plain word, wherever the brand is shown.
- **Spud the mascot** (`<Mascot />`) is the same mark, pink, shown large in empty states and the "You're in!" celebration (`components/celebration.tsx`). Mood `cheer` swaps the eyes for happy ^ ^ eyes. Never as decoration in chrome.
- **The landing page is always dark** (`theme-dark` on its `<main>`, defined in `globals.css` with the same values as the dark theme), whatever the device setting. The rest of the app follows the device.
- **App icons** (`public/icons/`) are rendered from the mark: white on pink, maskable at 62% so it survives circle crops, favicon pink on transparent.
- **No stock photos.** A party without its own photo gets a generated cover (`<PartyCover />`, `lib/cover.ts`): a per-type gradient seeded by the title, the type's icon, and the main game as the headline. Old Unsplash URLs are treated as "no photo". The link-preview image draws the same cover.

## Type scale (four steps, nothing in between)

| Step | Classes | Use |
| --- | --- | --- |
| Screen title | `font-display text-3xl font-extrabold` | One per screen |
| Section/card title | `font-display text-lg font-extrabold` | Section headers, card titles |
| Body | `text-sm` / `text-base` | Everything |
| Caption | `text-xs text-soil-800/50` | Metadata, timestamps |

Display font (Plus Jakarta Sans, 800 max) is reserved for the two title steps; Inter for everything else.

## Components enforce the rules

- `Badge` has two tones: `neutral` (all metadata — games, platforms, event type,
  skill) and `positive` (green status). There is no pink badge.
- `Button` has `primary` (pink), `outline`, `ghost`, `danger`. There is no green button.
- Radii: cards `rounded-card` (24px), inputs and buttons `rounded-xl` (12px), chips and badges pill.
- Contrast: Spuds Pink (`spud-400`, #d6335a) and `sprout-600` (#1f7a3a) both pass WCAG AA with white text and as text on white. `spud-300` (#ff6b8a, the original light pink) is for tints and decoration only, never text or filled buttons.
- Form fields get a visible label above (`Field`); placeholders are examples, not questions.
- Status words are human ("Live", "Done", "Cancelled"), never raw database values.

## Guardrail

`npm run lint:design` fails if emoji appear in `src/` outside the whitelist.
Run it before committing UI work.

## Dark mode

The app follows the device's light/dark setting. `globals.css` swaps the values of the role colours (`surface`, `cream-*`, `soil-800` as ink, the pink/green scales) under `prefers-color-scheme: dark`, so components need no `dark:` variants as long as they use those names. Don't hard-code hex colours or `white`/`black` fills in components; `text-white` is fine on pink fills and photo overlays.

## Layout

- Pages are sections divided by a rule and spacing (see `Section` on the party page), not stacks of cards. Cards are for things you tap: a party, a clan, a list of rows.
- Party page on wide screens (lg+): details on the left, a sticky booking box with the RSVP panel on the right.
- Loading: routes have `loading.tsx` with `Skeleton` placeholders shaped like the page.
