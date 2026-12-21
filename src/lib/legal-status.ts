/**
 * Switches for the legal pages. Both are flipped by hand, in code, once a
 * lawyer has approved the wording (see docs/launch-pack-brief.md, Part B).
 */

/** true: every legal page shows the "Draft, not in effect" banner and is kept out of search engines. */
export const LEGAL_DRAFT = true;

/**
 * true: signup asks people to agree to the Terms and Privacy Policy and to
 * confirm their age, and records it. Leave off until LEGAL_DRAFT is false.
 */
export const SIGNUP_AGREEMENT = process.env.NEXT_PUBLIC_SIGNUP_AGREEMENT === "on";

/** The version recorded with each agreement; change it when the Terms change. */
export const TERMS_VERSION = "2026-12-21";
/** The age people confirm at signup. The lawyer memo recommends 18. */
export const MINIMUM_AGE = 18;
