import type { JoinPolicy, PlaceType, RsvpStatus } from "./types";

/**
 * Who can join a party. A party at someone's home always needs the host's
 * approval; a venue party uses whatever the host picked. The database
 * enforces the same rule (migration 00021, events_home_needs_approval).
 */
export function joinPolicyFor(place: PlaceType, chosen: JoinPolicy): JoinPolicy {
  return place === "home" ? "approve" : chosen;
}

/** Statuses that mean the guest is in (confirmed or queued for a spot). */
export function isApproved(status: RsvpStatus | null | undefined) {
  return status === "going" || status === "waitlist";
}

/** How many requests a host still has to answer. */
export function pendingRequests(attendees: { status: string }[]) {
  return attendees.filter((a) => a.status === "requested").length;
}

/** The join button's label, for signed-in and logged-out visitors alike. */
export function joinLabel(policy: JoinPolicy, spotsLeft: number) {
  const spots = `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left`;
  if (policy === "approve")
    return spotsLeft > 0 ? `Request to join · ${spots}` : "Request to join";
  return spotsLeft > 0 ? `Join this party · ${spots}` : "Join waitlist";
}
