export const REPORT_REASONS = [
  { value: "harassment", label: "Harassment or threats" },
  { value: "unsafe", label: "Unsafe party or location" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "spam", label: "Spam or scam" },
  { value: "fake", label: "Fake profile or party" },
  { value: "other", label: "Something else" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];
