/**
 * Turns a database or storage error into something to show a person.
 *
 * The raw text is for developers ("new row violates check constraint
 * events_text_limits"), names tables and columns, and helps nobody using the
 * app. The exception is errors our own database triggers raise on purpose
 * (code P0001): those are written for people ("This party isn't open for
 * RSVPs.") and are passed through as they are.
 *
 * The real error is always logged on the server.
 */
type DbError = { message: string; code?: string | null };

const FALLBACK = "Something went wrong on our side. Please try again.";

const BY_CODE: Record<string, string> = {
  "23505": "That already exists.",
  "23514": "Some of that is too long or isn't allowed. Check what you entered and try again.",
  "23503": "That's no longer available.",
  "23502": "Something required is missing. Check what you entered and try again.",
  "42501": "You don't have permission to do that.",
  PGRST116: "We couldn't find that.",
};

export function userMessage(error: DbError, fallback: string = FALLBACK): string {
  if (error.code === "P0001" && error.message) return error.message;
  console.error("[spuds] database error:", error.code ?? "", error.message);
  return (error.code && BY_CODE[error.code]) || fallback;
}
