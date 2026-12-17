"use client";

import { Mascot } from "@/components/brand";
import { useEffect } from "react";

const COLORS = ["#d6335a", "#ff9cb2", "#ffd36b", "#7fd69a", "#8fcbf5", "#c4b2ff"];

// Fixed layout so server and client render the same pieces.
const PIECES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i % 7) * 0.06,
  drift: ((i * 53) % 60) - 30,
  spin: ((i * 97) % 540) + 180,
  color: COLORS[i % COLORS.length],
  round: i % 3 === 0,
}));

/** Spud cheering with a burst of confetti and a little buzz on phones. */
export function Celebration() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate?.([12, 60, 18]);
  }, []);

  return (
    <div className="relative mx-auto h-28 w-28">
      <div aria-hidden className="pointer-events-none absolute inset-x-[-120px] -top-6 h-56 overflow-visible motion-reduce:hidden">
        {PIECES.map((p, i) => (
          <span
            key={i}
            className="confetti-piece absolute top-0 block"
            style={
              {
                left: `${p.left}%`,
                width: p.round ? 8 : 6,
                height: p.round ? 8 : 12,
                borderRadius: p.round ? 999 : 2,
                backgroundColor: p.color,
                animationDelay: `${p.delay}s`,
                "--drift": `${p.drift}px`,
                "--spin": `${p.spin}deg`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <Mascot mood="cheer" className="spud-bounce relative size-28" />
    </div>
  );
}
