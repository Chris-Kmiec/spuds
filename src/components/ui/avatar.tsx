"use client";

import { cn, initials } from "@/lib/utils";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const sizes = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-14 text-base",
  xl: "size-24 text-2xl",
} as const;

/** The CSS size of each avatar in pixels, so the picture is fetched at that size (×2 on sharp screens). */
export const AVATAR_PX = { sm: 32, md: 40, lg: 56, xl: 96 } as const;

// Soft background + readable ink pairs for initials. Picked from the name so
// a person keeps the same colour everywhere.
const TONES = [
  "bg-spud-100 text-spud-600",
  "bg-sprout-100 text-sprout-600",
  "bg-amber-100 text-amber-800",
  "bg-sky-100 text-sky-800",
  "bg-violet-100 text-violet-800",
  "bg-cream-200 text-soil-800",
] as const;

export function avatarTone(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}

/**
 * A round profile picture that falls back to initials whenever the image is
 * missing or fails to load (offline, ad blocker, the avatar service down),
 * so people never see a broken-image icon with their name spilling out.
 *
 * The picture goes through next/image, so the browser gets a copy resized to
 * the circle it fills (a 40 px circle gets an 80 px picture, not the 2,560 px
 * original) and nothing is fetched before the page's CSS and scripts.
 */
export function Avatar({
  src,
  name,
  size = "md",
  className,
}: {
  src?: string | null;
  name: string;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => setFailed(false), [src]);
  // An image that failed before React hydrated never fires onError.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);

  const showImage = !!src && !failed;
  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full font-display font-bold ring-2 ring-surface",
        avatarTone(name || "?"),
        sizes[size],
        className
      )}
    >
      {showImage ? (
        <Image
          ref={imgRef}
          src={src}
          alt=""
          width={AVATAR_PX[size]}
          height={AVATAR_PX[size]}
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden>{initials(name)}</span>
      )}
      <span className="sr-only">{name}</span>
    </div>
  );
}
