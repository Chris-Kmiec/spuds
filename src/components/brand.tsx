import { cn } from "@/lib/utils";

/** Outline of the logo mark's potato body (dimple on the right). */
const SPUD_BODY =
  "M37.68 33 C43.3 30.0 51.3 27.5 58.14 27 C65.0 26.5 72.6 27.2 78.6 30 C84.6 32.8 90.8 38.5 94.41 44 C98.0 49.5 99.1 57.5 99.99 63 C100.9 68.5 100.5 72.7 99.99 77 C99.4 81.3 97.1 85.0 96.73 89 C96.3 93.0 98.0 97.2 97.66 101 C97.3 104.8 96.3 108.5 94.41 112 C92.5 115.5 89.9 119.4 86.04 122 C82.2 124.6 77.0 126.5 71.16 127.5 C65.3 128.5 57.2 128.9 50.7 128 C44.2 127.1 37.1 125.7 32.1 122 C27.1 118.3 23.3 112.0 20.94 106 C18.6 100.0 18.3 93.0 18.15 86 C18.0 79.0 18.9 70.8 20.01 64 C21.1 57.2 21.7 50.2 24.66 45 C27.6 39.8 32.1 36.0 37.68 33 Z";
const BAND = "M16 62 A44 38 0 0 1 104 62";

/**
 * The logo mark: an upright potato in a gaming headset, eyes only. One colour
 * (currentColor) with real cut-outs, so it works on any background: pink on
 * cream, white on pink, pink on dark. <Mascot /> shows it large.
 */
export function SpudMark({
  className,
  title,
  id = "spud-mark",
  eyes = "open",
}: {
  className?: string;
  title?: string;
  /** "happy" draws closed ^ ^ eyes, for celebrations. */
  eyes?: "open" | "happy";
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
            {eyes === "open" ? (
              <>
                <ellipse cx="49" cy="68" rx="7.5" ry="12" fill="#000" />
                <ellipse cx="73" cy="67" rx="7.5" ry="12" fill="#000" />
              </>
            ) : (
              <path
                d="M41 72 Q49 59 57 72 M65 71 Q73 58 81 71"
                fill="none"
                stroke="#000"
                strokeWidth="6"
                strokeLinecap="round"
              />
            )}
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
 * Spud the mascot: the same character as the logo mark, used large in empty
 * states and celebrations. "cheer" swaps the eyes for happy ^ ^ eyes.
 */
export function Mascot({
  className,
  mood = "happy",
  title,
}: {
  className?: string;
  mood?: "happy" | "cheer";
  title?: string;
}) {
  return (
    <SpudMark
      className={cn("text-spud-400", className)}
      title={title}
      eyes={mood === "cheer" ? "happy" : "open"}
      id={mood === "cheer" ? "spud-mark-cheer" : "spud-mark"}
    />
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
