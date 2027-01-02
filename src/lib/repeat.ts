/**
 * Repeating parties: the wording shown to people. The dates themselves are
 * worked out by the database (next_party_start in migration 00020), which
 * follows the same rules: weekly, every 2 weeks, or monthly on the same
 * weekday of the month ("2nd Thursday"; a 5th week counts as the 4th).
 */
import { knownTz } from "./utils";

export type RepeatFrequency = "weekly" | "biweekly" | "monthly";

export const REPEAT_OPTIONS: { value: RepeatFrequency; label: string }[] = [
  { value: "weekly", label: "Every week" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "monthly", label: "Every month" },
];

/** Short label for a card badge. */
export const REPEAT_BADGE: Record<RepeatFrequency, string> = {
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  monthly: "Monthly",
};

const ORDINALS = ["1st", "2nd", "3rd", "4th"];

function localParts(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: knownTz(timeZone),
    weekday: "long",
    day: "numeric",
  }).formatToParts(new Date(iso));
  return {
    weekday: parts.find((p) => p.type === "weekday")!.value,
    day: Number(parts.find((p) => p.type === "day")!.value),
  };
}

/** e.g. "Every Thursday", "Every other Thursday", "Monthly, 2nd Thursday". */
export function describeRepeat(
  frequency: RepeatFrequency,
  startIso: string,
  timeZone: string
) {
  const { weekday, day } = localParts(startIso, timeZone);
  if (frequency === "weekly") return `Every ${weekday}`;
  if (frequency === "biweekly") return `Every other ${weekday}`;
  const nth = Math.min(Math.ceil(day / 7), 4);
  return `Monthly, ${ORDINALS[nth - 1]} ${weekday}`;
}
