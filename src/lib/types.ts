export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  onboarded: boolean;
  created_at: string;
};

/**
 * The signed-in user's own profile plus their private fields (home
 * coordinates live in profile_private, which only they can read).
 */
export type MyProfile = Profile & {
  latitude: number | null;
  longitude: number | null;
};

export type GamingProfile = {
  id: string;
  user_id: string;
  favorite_games: string[];
  platforms: string[];
  play_styles: string[];
  availability: string[];
  goals: string[];
};

export type EventRow = {
  id: string;
  host_id: string;
  community_id: string | null;
  title: string;
  description: string | null;
  image_url: string | null;
  event_type: "gaming_party" | "board_game" | "watch_party" | "sports_party";
  games: string[];
  platforms: string[];
  start_time: string;
  end_time: string | null;
  timezone: string;
  location_name: string | null;
  /** Public "City, ST", derived from the private address by the database. */
  area: string | null;
  /**
   * Approximate public pin (150–400 m off). The exact point and the street
   * address are in PartyLocation, visible only to the host and confirmed guests.
   */
  latitude: number | null;
  longitude: number | null;
  capacity: number;
  /** "approval": guests request to join and the host approves each one. */
  join_mode: "open" | "approval";
  /** "invite": hidden everywhere; only people with the host's link can see it */
  visibility: "public" | "invite";
  /** hosted by a demo account; set by the database (migration 00042) */
  demo: boolean;
  price: number;
  skill_level: "all" | "beginner" | "intermediate" | "competitive";
  equipment: string | null;
  rules: string | null;
  featured: boolean;
  status: "draft" | "published" | "cancelled" | "completed";
  created_at: string;
  /** Set when the party repeats; see PartySeries. */
  series_id: string | null;
};

/** A repeating party's schedule (migration 00020). */
export type PartySeries = {
  frequency: "weekly" | "biweekly" | "monthly";
  active: boolean;
};

/** Row of event_locations: only readable by the host and confirmed guests. */
export type PartyLocation = {
  event_id: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type EventWithHost = EventRow & {
  host: Profile;
  attendees: { count: number }[];
};

export type Attendee = {
  id: string;
  event_id: string;
  user_id: string;
  /** requested/declined only on approval parties; visible to that guest and the host. */
  status: "going" | "waitlist" | "cancelled" | "requested" | "declined";
  guests: number;
  /**
   * The guest's note to the host. Always null when read from
   * event_attendees: it lives in rsvp_notes, which only the guest and the
   * host can read.
   */
  message: string | null;
  joined_at: string;
  /** Set by the host via set_attendance(); null until checked in. */
  checked_in_at?: string | null;
  /** "self": the guest tapped "I'm here"; "host": the host recorded it */
  checked_in_by?: "self" | "host" | null;
  profile?: Profile;
};

export type Community = {
  id: string;
  creator_id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  privacy: "public" | "private";
  games: string[];
  location: string | null;
  created_at: string;
};

/** What a party card or page shows about the clan hosting it. */
export type ClanSummary = Pick<Community, "name" | "slug" | "image_url">;

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  sender?: Profile;
};

export type Notification = {
  id: string;
  user_id: string;
  actor_id: string | null;
  type:
    | "waitlist_promoted"
    | "new_rsvp"
    | "new_review"
    | "new_follow"
    | "after_party"
    | "party_repeat"
    | "friend_going"
    | "join_request"
    | "request_approved"
    | "party_cancelled"
    | "share_again"
    | "party_starting";
  event_id: string | null;
  body: string;
  link: string;
  read: boolean;
  created_at: string;
  actor?: Pick<Profile, "username" | "display_name" | "avatar_url"> | null;
};

export type Review = {
  id: string;
  reviewer_id: string;
  reviewed_user_id: string;
  event_id: string;
  rating: number;
  comment: string | null;
  tags: string[];
  created_at: string;
  reviewer?: Profile;
};
