import { cn } from "@/lib/utils";

/** Outline of the logo mark's potato body (dimple on the right). */
const SPUD_BODY =
  "M37.68 33 C43.3 30.0 51.3 27.5 58.14 27 C65.0 26.5 72.6 27.2 78.6 30 C84.6 32.8 90.8 38.5 94.41 44 C98.0 49.5 99.1 57.5 99.99 63 C100.9 68.5 100.5 72.7 99.99 77 C99.4 81.3 97.1 85.0 96.73 89 C96.3 93.0 98.0 97.2 97.66 101 C97.3 104.8 96.3 108.5 94.41 112 C92.5 115.5 89.9 119.4 86.04 122 C82.2 124.6 77.0 126.5 71.16 127.5 C65.3 128.5 57.2 128.9 50.7 128 C44.2 127.1 37.1 125.7 32.1 122 C27.1 118.3 23.3 112.0 20.94 106 C18.6 100.0 18.3 93.0 18.15 86 C18.0 79.0 18.9 70.8 20.01 64 C21.1 57.2 21.7 50.2 24.66 45 C27.6 39.8 32.1 36.0 37.68 33 Z";
const BAND = "M16 62 A44 38 0 0 1 104 62";

/**
 * The logo mark: an upright potato in a gaming headset, eyes only. One colour
 * (currentColor) with real cut-outs, so it works on any background: pink on
 * cream, white on pink, pink on dark. Spud the mascot (below) is the
 * illustrated version for empty states and celebrations.
 */
export function SpudMark({
  className,
  title,
  id = "spud-mark",
}: {
  className?: string;
  title?: string;
  /** Mask id; identical on every copy, so sharing it across a page is fine. */
  id?: string;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <mask id={id}>
          <rect width="120" height="120" fill="#000" />
          <g transform="translate(60 57) scale(.8) translate(-60 -70)">
            <path d={SPUD_BODY} fill="#fff" />
            <ellipse cx="49" cy="68" rx="7.5" ry="12" fill="#000" />
            <ellipse cx="73" cy="67" rx="7.5" ry="12" fill="#000" />
            {/* gap between head and band, then the band itself */}
            <path d={BAND} fill="none" stroke="#000" strokeWidth="22" strokeLinecap="round" />
            <path d={BAND} fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round" />
            <rect x="6" y="44" width="20" height="32" rx="9" fill="#fff" stroke="#000" strokeWidth="4.5" />
            <rect x="94" y="44" width="20" height="32" rx="9" fill="#fff" stroke="#000" strokeWidth="4.5" />
          </g>
        </mask>
      </defs>
      <rect width="120" height="120" fill="currentColor" mask={`url(#${id})`} />
    </svg>
  );
}

/**
 * Spud, the mascot: a potato in a gaming headset. Drawn as one SVG so it is
 * crisp at any size and identical on every device (the emoji wasn't).
 * Fixed colours: it's an illustration, the same in light and dark mode.
 */
export function Mascot({
  className,
  mood = "happy",
  title,
}: {
  className?: string;
  /** "cheer" opens the mouth and raises the brows, for celebrations. */
  mood?: "happy" | "cheer";
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {/* headset band, outlined so it reads on pink too */}
      <path
        d="M22 58 C20 6, 100 6, 98 58"
        fill="none"
        stroke="#272727"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d="M22 58 C20 6, 100 6, 98 58"
        fill="none"
        stroke="#d6335a"
        strokeWidth="5"
        strokeLinecap="round"
      />
      {/* body */}
      <path
        d="M60 26 C86 24 101 44 100 68 C99 93 82 108 58 106 C34 104 20 90 21 66 C22 42 36 28 60 26 Z"
        fill="#f2c98a"
        stroke="#272727"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      {/* spots */}
      <ellipse cx="80" cy="44" rx="4" ry="3" fill="#d9a866" />
      <ellipse cx="38" cy="90" rx="3.5" ry="2.5" fill="#d9a866" />
      <ellipse cx="84" cy="86" rx="2.5" ry="2" fill="#d9a866" />
      {/* ear cups */}
      <rect x="13" y="50" width="16" height="24" rx="7" fill="#d6335a" stroke="#272727" strokeWidth="4" />
      <rect x="91" y="50" width="16" height="24" rx="7" fill="#d6335a" stroke="#272727" strokeWidth="4" />
      {/* mic */}
      <path d="M23 74 C26 90, 38 94, 46 92" fill="none" stroke="#272727" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="48" cy="91.5" r="3.5" fill="#272727" />
      {/* eyes */}
      {mood === "cheer" ? (
        <>
          <path d="M42 60 Q48 52 54 60" fill="none" stroke="#272727" strokeWidth="4" strokeLinecap="round" />
          <path d="M66 60 Q72 52 78 60" fill="none" stroke="#272727" strokeWidth="4" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx="48" cy="60" rx="5" ry="6.5" fill="#272727" />
          <ellipse cx="72" cy="60" rx="5" ry="6.5" fill="#272727" />
          <circle cx="49.8" cy="57.5" r="1.8" fill="#fff" />
          <circle cx="73.8" cy="57.5" r="1.8" fill="#fff" />
        </>
      )}
      {/* cheeks */}
      <ellipse cx="38" cy="72" rx="5" ry="3.2" fill="#ff9cb2" opacity="0.85" />
      <ellipse cx="82" cy="72" rx="5" ry="3.2" fill="#ff9cb2" opacity="0.85" />
      {/* mouth */}
      {mood === "cheer" ? (
        <path d="M51 72 Q60 86 69 72 Z" fill="#272727" stroke="#272727" strokeWidth="3" strokeLinejoin="round" />
      ) : (
        <path d="M52 73 Q60 80 68 73" fill="none" stroke="#272727" strokeWidth="3.5" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** The Spuds logo: Spud plus the wordmark. */
export function Logo({
  className,
  markClassName,
  showWordmark = true,
}: {
  className?: string;
  markClassName?: string;
  showWordmark?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <SpudMark className={cn("size-8 shrink-0 text-spud-400", markClassName)} />
      {showWordmark && (
        <span className="font-display text-xl font-extrabold tracking-tight">
          spuds
        </span>
      )}
    </span>
  );
}
