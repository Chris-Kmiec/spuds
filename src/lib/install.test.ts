import { describe, expect, it } from "vitest";
import { INSTALL_SNOOZE_DAYS, installMode, isIos } from "./install";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPAD =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";
const PIXEL =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
const now = Date.UTC(2027, 0, 4);
const base = { standalone: false, dismissedAt: null, now, hasPrompt: false, touch: true };

describe("isIos", () => {
  it("knows iPhones, and iPads that claim to be Macs", () => {
    expect(isIos(IPHONE)).toBe(true);
    expect(isIos(IPAD, 5)).toBe(true);
    expect(isIos(IPAD, 0)).toBe(false); // a real Mac
    expect(isIos(PIXEL, 5)).toBe(false);
  });
});

describe("installMode", () => {
  it("uses the browser's own prompt when it offers one", () => {
    expect(installMode({ ...base, userAgent: PIXEL, hasPrompt: true })).toBe("prompt");
  });
  it("shows the two-tap instructions on iPhone and iPad", () => {
    expect(installMode({ ...base, userAgent: IPHONE })).toBe("ios");
    expect(installMode({ ...base, userAgent: IPAD, maxTouchPoints: 5 })).toBe("ios");
  });
  it("doesn't ask on a laptop, even though desktop Chrome can install", () => {
    expect(installMode({ ...base, userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/126", hasPrompt: true, touch: false })).toBeNull();
  });
  it("stays quiet when there is nothing to offer", () => {
    expect(installMode({ ...base, userAgent: PIXEL })).toBeNull();
    expect(installMode({ ...base, userAgent: IPAD, maxTouchPoints: 0 })).toBeNull();
  });
  it("never shows once Spuds is on the home screen", () => {
    expect(installMode({ ...base, userAgent: IPHONE, standalone: true })).toBeNull();
    expect(installMode({ ...base, userAgent: PIXEL, hasPrompt: true, standalone: true })).toBeNull();
  });
  it("respects Not now, then offers again after the snooze", () => {
    const day = 86_400_000;
    expect(installMode({ ...base, userAgent: IPHONE, dismissedAt: now - day })).toBeNull();
    expect(
      installMode({ ...base, userAgent: PIXEL, hasPrompt: true, dismissedAt: now - (INSTALL_SNOOZE_DAYS - 1) * day }),
    ).toBeNull();
    expect(
      installMode({ ...base, userAgent: IPHONE, dismissedAt: now - (INSTALL_SNOOZE_DAYS + 1) * day }),
    ).toBe("ios");
  });
});
