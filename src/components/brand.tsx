import { cn } from "@/lib/utils";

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
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <Mascot className={cn("size-8 shrink-0", markClassName)} />
      {showWordmark && (
        <span className="font-display text-xl font-extrabold tracking-tight">
          Spuds
        </span>
      )}
    </span>
  );
}
