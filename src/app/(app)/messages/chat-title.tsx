"use client";

import { useEffect, useRef, type ReactNode } from "react";

let focusNext = false;

/** Called when a chat is picked from the list. */
export function focusNextChat() {
  focusNext = true;
}

/**
 * The open chat's name. Beside the list (wide windows) picking a chat moves
 * keyboard focus here, so Tab goes on into the chat instead of through the
 * rest of the list. Opening a chat any other way leaves focus alone.
 */
export function ChatTitle({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusNext && window.matchMedia("(min-width: 1024px)").matches)
      ref.current?.focus();
    focusNext = false;
  }, []);

  return (
    <h1
      ref={ref}
      tabIndex={-1}
      className="truncate font-display text-lg font-extrabold outline-none"
    >
      {children}
    </h1>
  );
}
