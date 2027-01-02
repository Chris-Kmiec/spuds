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
| Screen title | `font-display text-3xl font-extrabold`; `text-2xl` on a screen with a back link | One per screen, through `PageHeader` |
| Section/card title | `font-display text-lg font-extrabold` | Section headers, card titles |
| Body | `text-sm` / `text-base` | Everything |
| Caption | `text-xs text-soil-800/70` | Metadata, timestamps |

Display font (Plus Jakarta Sans, 800 max) is reserved for the two title steps; Inter for everything else.

## Components enforce the rules

- `Badge` has two tones: `neutral` (all metadata — games, platforms, event type,
  skill) and `positive` (green status). There is no pink badge.
- `Button` has `primary` (pink), `outline`, `ghost`, `danger`. There is no green button.
- Radii: cards `rounded-card` (24px), inputs and buttons `rounded-xl` (12px), chips and badges pill.
- Contrast: Spuds Pink (`spud-400`, #d6335a) and `sprout-600` (#1f7a3a) both pass WCAG AA with white text and as text on white. `spud-300` (#ff6b8a, the original light pink) is for tints and decoration only, never text or filled buttons.
- Muted text is `text-soil-800/70` and never lighter. `/60` and below fail WCAG AA on the cream and card backgrounds in one theme or the other. Lighter tints (`/40`, `/50`) are for icons, borders and dividers only. Placeholders are `/60`.
- Amber is for the star icon only. The rating number beside it is normal text: amber text on a white card is unreadable.
- Spuds Pink is the same value (#d6335a) in dark mode: the brighter pink it used to switch to failed AA under white button text.
- Every focusable element shows a 2px pink focus ring for keyboard users (one global `:focus-visible` rule in `globals.css`). Don't remove outlines on individual components.
- Anything that toggles says so to screen readers: `Chip` sets `aria-pressed`; rating stars are a radio group. An icon-only button needs an `aria-label`, and if it also shows text the label starts with that text.
- Dialogs and sheets use `useDialogFocus` (`src/lib/use-dialog-focus.ts`): focus moves in on open, Tab stays inside, Escape closes, focus returns to the opener.
- Form fields get a visible label above (`Field`); placeholders are examples, not questions.
- Screens start with `PageHeader`: the title, an optional `BackLink` (the one
  round back button, `overlay` on a cover photo), one optional `meta` line the
  task needs (a date, a party name) and an optional action at the right.
  Never a slogan or a subtitle under the title: if the screen needs
  explaining, the screen is wrong.
- Empty states are `EmptyState`: Spud, one short title, at most one sentence,
  and a button only when the person can do something about it.
- Labels are sentence case. No uppercase eyebrow labels, no decorative
  separators (`·`, `|`) between unrelated facts; put them on their own lines.
- Information appears once per screen. If the price is in the header line,
  it is not repeated in the facts list.
- Status words are human ("Live", "Done", "Cancelled"), never raw database values.

## Guardrail

`npm run lint:design` fails if emoji appear in `src/` outside the whitelist.
Run it before committing UI work.

## Dark mode

The app follows the device's light/dark setting. `globals.css` swaps the values of the role colours (`surface`, `cream-*`, `soil-800` as ink, the pink/green scales) under `prefers-color-scheme: dark`, so components need no `dark:` variants as long as they use those names. Don't hard-code hex colours or `white`/`black` fills in components; `text-white` is fine on pink fills and photo overlays.

## Layout

- Pages are sections divided by a rule and spacing (see `Section` on the party page), not stacks of cards. Cards are for things you tap: a party, a clan, a list of rows.
- Party page on wide screens (lg+): details on the left, a sticky booking box with the RSVP panel on the right.
- **Wide screens (`lg`, 1024px and up): the job picks the layout.** Switching
  between items while working: list + detail (Messages). Browsing to choose
  one: a grid (Clans). Reading or managing one thing: a main column plus a
  360px side column (party page, Host dashboard, Profile). Containers are
  `max-w-6xl`; only list + detail and the map go full width. Forms and
  single-column reading stay at `max-w-xl`. Never invent content to fill a
  column: if there is nothing for the side, don't have one. Below `lg`, keep
  the phone layout (Discover's map panel, from 768px, is the exception).
  A signed-in screen asks for the width with `data-page="wide"` on its root
  **and on its `loading.tsx`**; Messages uses `"split"` (`globals.css`).
- Loading: routes have `loading.tsx` with `Skeleton` placeholders shaped like the page.
  One placeholder per tap: a list screen with detail screens under it keeps
  its own in an `(index)` folder, because one in the parent folder shows
  first on every screen below. Screens without a shape of their own use
  `ListLoading`.

## Cards

Party cards sit side by side in rails and grids, so every card is the same
height. The rule: **fixed slots, not content-sized rows.** Each slot takes the
same space on every card whether it's full, short or empty, so cards line up by
construction, not by measuring (`components/event-card.tsx` is the reference).

| Slot | Rule |
| --- | --- |
| Cover | Fixed height (`h-36`). Overlay badges in one row; the type badge never shrinks, the repeat badge truncates. |
| Title | Clamped to 2 lines and always 2 lines tall (`line-clamp-2 min-h-11`), so a short title leaves space rather than pulling everything up. |
| Games | One row (`h-6`, `overflow-hidden`): at most 2 chips, then `+N`. The main game keeps its full name up to 60% of the row; the second chip gives way first. Long names truncate with an ellipsis inside the chip (full name in `title`); `+N` never shrinks. |
| Date, location | One line each (`h-5`), truncated. Distance stays visible; the place name gives way. |
| Optional lines (clan) | Reserve their line on every card, empty when absent (`aria-hidden`). Placed last in the metadata block, just above the footer, so the gap reads as breathing room, not a hole. |
| Footer | Host and going count, pinned to the bottom (`mt-auto`). Host name truncates; rating and count never do. |

- **Stretch as a backstop.** Link `h-full` → `Card flex h-full flex-col` → body
  `flex-1 flex-col`. Grid and flex rows stretch items by default, so if a slot is
  ever added without a reserved height the footer still lines up.
- **No new optional rows.** A new piece of information goes into an existing
  slot or gets its own reserved slot here. Anything that only some cards show
  must not change a card's height.
- **Why reserve the clan line instead of folding it in:** the cover's bottom
  belongs to the generated headline and its top row to type and repeat, and the
  footer's host name is a safety signal we don't want to crowd. A reserved
  line keeps the clan, the host and the full "clan party" label readable.
