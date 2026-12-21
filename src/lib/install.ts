/**
 * Whether to offer "add Spuds to your home screen", and how. Pure, so the
 * rules can be unit tested; the component (components/install-prompt.tsx)
 * feeds it what the browser says.
 *
 * - "prompt": the browser handed us an install prompt (Android, Chrome).
 * - "ios": no such thing on iPhone and iPad, so we show the two taps instead.
 * - null: already installed, recently dismissed, or not a phone or tablet
 *   (desktop Chrome can install sites too; we don't ask there).
 */
export type InstallMode = "prompt" | "ios" | null;

/** After "Not now" we stay quiet this long before offering again. */
export const INSTALL_SNOOZE_DAYS = 90;
export const INSTALL_DISMISSED_KEY = "spuds-install-dismissed";
/** Fired on `window` when the browser's install offer arrives or is used up. */
export const INSTALL_CHANGE_EVENT = "spuds-install-change";

export function isIos(userAgent: string, maxTouchPoints = 0) {
  // iPadOS calls itself a Mac; the touch screen gives it away.
  return /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function installMode(input: {
  userAgent: string;
  maxTouchPoints?: number;
  /** running from the home screen already (display-mode or navigator.standalone) */
  standalone: boolean;
  /** when "Not now" was last tapped (ms), from localStorage */
  dismissedAt: number | null;
  now: number;
  /** the browser fired `beforeinstallprompt` */
  hasPrompt: boolean;
  /** a touch-first device; laptops can install too, but we only ask phones */
  touch: boolean;
}): InstallMode {
  if (input.standalone) return null;
  if (
    input.dismissedAt !== null &&
    input.now - input.dismissedAt < INSTALL_SNOOZE_DAYS * 86_400_000
  )
    return null;
  if (input.hasPrompt) return input.touch ? "prompt" : null;
  if (isIos(input.userAgent, input.maxTouchPoints)) return "ios";
  return null;
}
