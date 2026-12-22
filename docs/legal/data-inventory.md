> **DRAFT FOR LEGAL REVIEW, NOT IN EFFECT**
>
> Last updated: 2026-12-21

# Spuds data inventory

What Spuds collects, where it lives, who can see it, why, and how long it is
kept. The Terms, Privacy Policy and lawyer memo are built from this page.

Every row was checked against the code and the database schema on
2026-12-21 (migrations `00001` to `00046`). The "Source" column says where to
look. If the product changes, change this page first.

**How to read "who can see it":**

- **Anyone** means anyone on the internet, signed in or not. The database
  allows it, even where the app has no screen that shows it to signed-out
  visitors.
- **Members** means anyone signed in.
- **Spuds** means the founder, using the Supabase dashboard. He can read
  everything in the database. There are no other staff.

## 1. Account

| Data | Where stored | Who can see it | Why | Kept | Source |
| --- | --- | --- | --- | --- | --- |
| Email address | Supabase Auth (`auth.users`) | The user, Spuds | Sign-in, account recovery, notification emails | Until the account is deleted | `src/app/(auth)/actions.ts` |
| Password | Supabase Auth, stored as a hash. Spuds never sees the password itself | Nobody | Sign-in | Until the account is deleted | Supabase Auth |
| Discord sign-in details: Discord user id, username, avatar address, email | Supabase Auth (`auth.identities`), only for people who choose "Continue with Discord" | The user, Spuds | Sign-in without a password | Until the account is deleted | `signInWithOAuth` in `src/app/(auth)/actions.ts` |
| Username, display name, bio | `profiles` | Anyone | So hosts and guests know who they are meeting | Until the account is deleted | `profiles` select policy is open |
| Profile photo | Supabase Storage, `avatars` bucket (public) | Anyone with the link | Same | Until replaced or the account is deleted (see section 9) | `src/lib/upload.ts` |
| Location label the user types or picks, such as "Ferndale, MI" | `profiles.location` | Anyone | Shown on the profile | Until changed or the account is deleted | `src/app/(app)/discover/actions.ts` |
| Gaming profile: favourite games, platforms, play styles, availability, goals | `gaming_profiles` | Anyone | Party suggestions, the "your game" map marker, shown on the profile | Until changed or the account is deleted | `src/app/onboarding/actions.ts` |
| How a new member arrived: the first party page they opened in their first week, and who invited them if the link said | `signup_sources` | Only the member (and Spuds). The inviter cannot see it | To learn which links and hosts bring people | Until the account is deleted. The inviter or party is blanked if either is deleted | Migration 00043; `tests/db/signup-sources.test.ts` |
| Sign-in times, IP address and browser of sign-ins | Supabase Auth logs | Spuds | Security. Supabase records these automatically | Per Supabase's log retention | Supabase Auth |

## 2. Location

| Data | Where stored | Who can see it | Why | Kept | Source |
| --- | --- | --- | --- | --- | --- |
| The user's approximate location: latitude and longitude rounded to two decimal places (about 1 km) | `profile_private` | Only the user (and Spuds) | To open Discover near them and sort parties by distance | Until changed or the account is deleted | `saveMyLocation` in `src/app/(app)/discover/actions.ts` |
| The browser's precise location | Not stored. It is rounded in the browser's request before saving | Nobody | Only asked for when the user taps to use their location | Not kept | Same |

Spuds does not track location in the background and has no location
history. One rounded point is stored per user, replaced each time.

## 3. Parties

| Data | Where stored | Who can see it | Why | Kept | Source |
| --- | --- | --- | --- | --- | --- |
| Party details: title, description, type, games, platforms, date and time, venue name, capacity, price, skill level, equipment, house rules, cover image, who can join | `events` | Anyone, for published parties. Only the host for drafts and cancelled parties | So people can find and decide on a party | Until the host's account is deleted. Past parties stay | `events` select policy |
| Public area, such as "Detroit, MI" | `events.area` | Anyone | So people know roughly where it is | Same | Migration 00018 |
| Public map pin | `events.latitude/longitude`, moved 150 to 400 metres from the real spot in a random direction | Anyone | A pin on the map that does not reveal the address | Same | Migration 00018 |
| Exact street address and exact coordinates | `event_locations` | Only the host and guests whose RSVP is "going" (and Spuds) | So confirmed guests can find the party | Same | `event_locations` select policy; tested in `tests/db/visibility.test.ts` |
| Cover photo, if the host uploads one | Supabase Storage, `event-images` bucket (public) | Anyone with the link | Shown on the party | See section 9 | `src/lib/upload.ts` |
| Invite-only parties: the whole party, including its guest list | `events.visibility = 'invite'` | Only the host, people who opened the host's invite link while signed in, and guests | Private game nights | Same | Migration 00039; `tests/db/invite-only.test.ts` |
| Invite code for an invite-only party | `event_invites` | Only the host (and Spuds) | The secret in the host's invite link | Until the party is deleted or the host resets it | Migration 00039 |
| Who opened an invite link: user, party, when | `event_invite_access` | That user and the host (and Spuds) | Lets an invited person see the party; shows the host who has the link | Until the party or the account is deleted | Migration 00039 |
| Repeat schedule (weekly and so on) | `party_series` | Anyone | Creates the next party automatically | Until the host's account is deleted | Migration 00020 |

## 4. RSVPs and attendance

| Data | Where stored | Who can see it | Why | Kept | Source |
| --- | --- | --- | --- | --- | --- |
| RSVP: who, which party, status (going, waitlist, cancelled), number of extra guests, when | `event_attendees` | Anyone, for going, waitlist and cancelled. Requests awaiting approval and declined requests: only that guest and the host | The guest list, capacity and waitlist | Until the party or the account is deleted | `event_attendees` select policy |
| Private note to the host | `rsvp_notes` | Only the guest and the host (and Spuds) | Lets a guest introduce themselves | Same | Migration 00035 |
| Check-in time, and whether the guest or the host recorded it | `event_attendees.checked_in_at`, `checked_in_by` | Same as the RSVP row. During the party, the host and going guests see it as a "Who's here" list | Guests tap "I'm here" or the host marks who came | Same | Migration 00019 |
| Day-before reminder sent | `party_reminders` | Spuds | So a reminder is sent once | Same | `src/app/api/cron/reminders/route.ts` |

## 5. Messages

| Data | Where stored | Who can see it | Why | Kept | Source |
| --- | --- | --- | --- | --- | --- |
| Party chat messages and direct messages: text, sender, time | `messages`, `conversations`, `conversation_participants` | Only people in that conversation (and Spuds) | Chat | Until the conversation's party or the sender's account is deleted. A guest who leaves a party loses access to its chat, but their past messages stay | Policies on `messages`; `tests/db/chat.test.ts` |

Messages are not end-to-end encrypted. Spuds can read them in the database
and may do so when handling a report.

## 6. Reviews, follows, clans, blocks and reports

| Data | Where stored | Who can see it | Why | Kept | Source |
| --- | --- | --- | --- | --- | --- |
| Reviews of hosts: star rating, comment, tags, who wrote it, which party | `reviews` | Anyone | Trust in hosts | Until the reviewer's, the host's account, or the party is deleted | Migration 00033 |
| Follows: who follows whom | `follows` | Anyone | Friend activity ("Dana is going") | Until either account is deleted | |
| Clans: name, description, image, games, area, members and their roles | `communities`, `community_members` | Anyone | Groups | Until the creator's account is deleted (the clan goes with it) | |
| Blocks: who blocked whom | `blocks` | Only the person who blocked (and Spuds) | Hides each person from the other and stops RSVPs, messages and follows between them | Until unblocked or either account is deleted | Migration 00024 |
| Whether a member is an admin | `app_admins` | Only that member (and Spuds) | Lets the founder use the numbers page and the demo switch | Until removed | Migration 00042 |
| Reports: who reported, who or which party was reported, reason, details, status | `reports` | Only Spuds. Not even the reporter can read it back | Safety | **Kept after either account is deleted.** The link to the account is removed, the reason and details stay | Migration 00024 |

## 7. Notifications and email

| Data | Where stored | Who can see it | Why | Kept | Source |
| --- | --- | --- | --- | --- | --- |
| In-app notifications: type, text, link, who caused it, read or unread, whether an email was sent | `notifications` | Only the recipient (and Spuds) | The bell | Until the account is deleted | |
| Agreement to the Terms: when, and which version | `profile_private.accepted_terms_at`, `accepted_terms_version` | Only the user (and Spuds) | Proof of agreement and of the age confirmation. **Not collected yet:** signup's agreement step is built but switched off | Until the account is deleted | Migration 00041; `tests/db/terms-acceptance.test.ts` |
| Email preference and unsubscribe token | `profile_private.email_opt_in`, `unsubscribe_token` | Only the user (and Spuds) | Honour "unsubscribe" | Until the account is deleted | `src/app/unsubscribe` |
| Emails sent | Resend (see section 8) | Spuds, Resend | Delivery | Per Resend's retention | `src/lib/email.ts` |

Emails Spuds sends today: a guest joined your party, a request to join your
party, your request was approved, you got off the waitlist, someone reviewed
you, someone you follow is going to a party, and a day-before reminder. Each
has an unsubscribe link. Spuds sends no marketing email. Account emails
(confirm your address, reset your password) come from Supabase Auth.

When someone files a report, a copy goes by email to the founder
(`REPORTS_EMAIL`), once that is configured.

## 8. Analytics and browser storage

| Data | Where stored | Who can see it | Why | Kept | Source |
| --- | --- | --- | --- | --- | --- |
| Page views: page address (with anything after "?" removed), referring site, country, device and browser type | Vercel Web Analytics | Spuds | To see which pages and links bring people | Per Vercel's retention | `src/components/analytics.tsx` |
| Party page views: which party, a random visitor id, the user id if signed in, first viewed time | `party_views` | The host sees counts only. Spuds sees rows | Host's "views" number | Until the party is deleted | `view-tracker.tsx`, migration 00021 |

Stored in the browser:

| Name | Kind | What it is | Lasts |
| --- | --- | --- | --- |
| `sb-<project>-auth-token` | Cookie, first-party | The sign-in session. Set only after signing in | Up to 400 days, renewed while in use; removed on log out |
| `spuds_visitor_id` | localStorage | A random id so one visitor's party views are counted once. Not linked to a name unless the visitor is signed in | Until the browser's site data is cleared |
| `spuds-install-dismissed` | localStorage | When "Not now" was tapped on the home-screen prompt | Same |
| `spuds-map-intro` | sessionStorage | That the map's opening animation has played | Until the tab closes |

Checked on 2026-12-21: a signed-out visitor to the landing page gets no
cookies at all. Vercel Web Analytics uses no cookies. There are no
advertising or cross-site trackers.

## 9. Outside services that receive data

| Service | What it receives | Why | Where it keeps data |
| --- | --- | --- | --- |
| **Supabase** | Everything in sections 1 to 7: the database, sign-in, and uploaded images | It is the database and sign-in provider | United States (AWS `us-east-2`, Ohio). Checked 2026-12-21 |
| **Vercel** | Every web request (IP address, browser), server logs, and the analytics in section 8 | Hosting | United States by default; `[CONFIRM in the Vercel dashboard]` |
| **Mapbox** | The visitor's IP address and browser when the map loads; the area of map being viewed; text a host types into the venue search; place names typed into "change area" | Map tiles and place search | United States per Mapbox's documentation; `[CONFIRM]` |
| **Resend** | Recipient email address and the content of each email | Sending email | United States per Resend's documentation; `[CONFIRM]` |
| **Discord** | Only when a user chooses "Continue with Discord": Discord learns they are signing in to Spuds | Sign-in | Discord's own terms |
| **Unsplash** | The visitor's IP address and browser, when a party uses one of the stock cover photos (images load from `images.unsplash.com`) | Cover photos | Unsplash's own terms |
| **DiceBear** | The visitor's IP address and browser, and the username used as the image seed, when a demo account's avatar loads (`api.dicebear.com`) | Demo avatars only. Real accounts upload a photo or show initials | DiceBear's own terms |
| **Google, Microsoft** | Nothing, unless the user taps "Add to calendar" and picks Google or Outlook. Then the party title, time, place and link are passed to that calendar in the link they open | Calendar | Their own terms |

Spuds does not sell data, and shares it with no one else.

## 10. What happens when an account is deleted

Built in migration 00040 and `deleteAccount` in
`src/app/(app)/profile/actions.ts`; live since 2026-12-21. A member chooses
Edit profile, then Delete account, and retypes their username. Tested in
`tests/db/delete-account.test.ts` and `e2e-local/delete-account.spec.ts`.

In order:

1. **Uploaded images are removed** from storage (profile photo, cover
   photos, clan images: everything in the member's own folder).
2. **Guests of their upcoming parties are told** the party is cancelled
   (going, waitlisted or awaiting approval). In-app notice, no email.
3. **Clans they created pass to another member** (an admin first, otherwise
   whoever joined earliest). A clan with nobody else in it is deleted.
4. **The sign-in record is deleted**, and with it, in one step:
   - the profile, gaming profile, approximate location and email preference
   - every party they hosted, past and upcoming, with its address, guest
     list, notes, chat, reviews, view counts and invite codes
   - their RSVPs and notes to hosts
   - every message they sent
   - reviews they wrote and reviews written about them
   - follows in both directions, and blocks in both directions
   - their notifications

What stays:

- **Reports** they filed or that were filed about them, with the link to
  their account removed. A report about a deleted person therefore no
  longer says who it was about; only the reason and the written details
  remain. (Before 00040 a reported person could not be deleted at all,
  because of a database rule. That is fixed.)
- Notifications other people received that they caused, without their name
  attached, and party view rows without their user id.
- Copies in Supabase's backups, Vercel's logs, Resend's email logs and the
  recipients' inboxes, for as long as those services keep them.

Consequences worth knowing:

1. Deleting a user removes their messages from other people's chats.
2. Deleting a host removes their past parties, so guests lose those from
   their history, and reviews of that host disappear.
3. Nothing stops a removed person signing up again with the same email.
   Whether to keep an identifier to prevent that is a question in the memo.

## 11. Things Spuds does not collect

- Payment details. Hosts can set a price, but Spuds takes no payments.
- Government ID, date of birth or age. **Nothing in the app asks for or
  checks age today.**
- Contacts, photos or files from the device, beyond an image the user picks
  to upload.
- Precise or background location.
- Advertising identifiers.

## 12. Retention in one line

Nothing is deleted on a schedule. Data stays until the user or host deletes
it, or the account is removed. Whether to set time limits (for example on
old messages, or on reports) is a question in the lawyer memo.
