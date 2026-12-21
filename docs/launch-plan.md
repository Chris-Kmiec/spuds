# Spuds launch plan: metro Detroit

Written 2026-12-20. For Chris, built to read on a phone.

**Goal:** 10 real hosts and 100 real guests in metro Detroit. Then write down
what worked so the next city takes half the effort.

**Ground rule:** this plan only uses what's live today. Anything that needs
code or data work is marked **needs build**.

---

## The short version

1. **Get hosts first, guests second.** A guest who opens an empty map
   doesn't come back. A host who gets three RSVPs probably does.
2. **Start in one small area, not all of metro Detroit.** Detroit is spread
   out and people drive. A 25-mile map with five parties scattered across
   it feels empty. Five parties within 15 minutes of each other feels busy.
3. **Your first hosts already run game nights somewhere else.** Smash and
   fighting-game organizers, board game groups, campus clubs, game stores.
   Spuds gives them a party page and an RSVP list. It doesn't have to create
   a community from nothing.
4. **Take the demo parties off the map at launch.** They now live in
   metro Detroit at made-up venues (moved 2026-12-20, migration 00027).
   That helps for testing, but they're still fake parties next to real
   ones. Hide them at launch and host two or three real parties yourself
   instead.
5. **Three dashboard jobs before day one:** Supabase Pro, the reminder key
   on Vercel, and turning on Vercel Analytics. Details below.

---

## 0. Before launch: things only you can do (about 1 hour)

| Do this | Why | Where |
| --- | --- | --- |
| Upgrade Supabase to Pro (about $25/mo) | On the free tier the whole app goes down after about a week without activity. One quiet week mid-launch and every shared link is dead. | Supabase dashboard |
| Add `SUPABASE_SERVICE_ROLE_KEY` on Vercel | The day-before reminder email needs it and **isn't sending without it**. Reminders are the cheapest fix for no-shows. | Vercel, Settings, Environment Variables |
| Add `REPORTS_EMAIL` on Vercel | So a safety report reaches you within minutes, not whenever you next open the database. | Same place |
| Turn on Vercel Web Analytics | It's already installed. Turning it on gives you free page views and referrers, so you can see whether Reddit or Discord sent people. Custom events need Pro; you don't need them yet. | Vercel, Analytics tab |
| Turn on leaked-password protection | One toggle that's still off. | Supabase, Auth settings |
| Decide on the demo parties (section 1) | — | — |

---

## 1. Cold start: who hosts first

### Pick one starting area

Where you can show up in person matters most. You should be at the first
three or four parties. Two options:

| Area | Why it could work | Watch out for |
| --- | --- | --- |
| **Woodward corridor:** Ferndale, Royal Oak, Berkley, up to Midtown Detroit | Lots of 20-somethings, walkable downtowns, bars and cafés with game nights | Fewer organized clubs than a campus |
| **Ann Arbor and Ypsilanti** | Students who are new, lonely and short on money, with clubs that already meet weekly; winter term starts in early January | Students leave in May; campus groups may not want a third-party app |

**My pick:** start wherever you live, and add the other area in week 3 or 4
once the first one has 5 or more parties a week. If you're between them,
start with the Woodward corridor. It fits the brief's audience (adults, not
only students) and doesn't depend on a school calendar. Confidence: medium.
**You decide.**

### First hosts, in order

| Rank | Who | Why them | What you offer |
| --- | --- | --- | --- |
| 1 | **You** | Guarantees the map isn't empty on day one, and you'll feel every rough edge. | — |
| 2 | **Smash and fighting-game organizers** (weekly locals) | They already run a weekly night with a list of regulars. Repeating parties fit them exactly. Their events are public on start.gg, so they're easy to find and contact. | A free party page with a rich Discord preview, RSVP and waitlist, "who invited you" links, and stats (views, RSVP rate, repeat guests). |
| 3 | **Board game groups and game-store tabletop nights** | Casual and beginner-friendly, held in public places. Low safety risk, and an easy first party for a nervous guest. | Same, plus capacity and a waitlist so tables don't overflow. |
| 4 | **Campus clubs** (esports, tabletop, anime, Smash) | Weekly meetings, new members every term, and a strong pull for the lonely-and-broke audience. | "Open one night a month to non-members with an RSVP cap." Request to join lets the club approve each guest. |
| 5 | **Board game cafés and bars with game nights** | They want butts in seats on slow nights. | A free listing that brings new faces, and you posting about it. |
| 6 | **Individuals with a couch and a console** | This is the long-term heart of Spuds, but home parties carry the most safety risk. | Add them from week 2, using Request to join (section 7). |
| 7 | **Sports-bar watch parties** (Lions, Pistons, Red Wings) | Secondary to gaming, but in metro Detroit a Lions watch party is the easiest "come hang out" pitch there is, and January is playoff season. | Use it as a hook, not the brand. One or two parties a week at most. |

**What you offer every host:**

- You set up the first party with them, or for them (10 minutes on the phone).
- You show up to the first one.
- You post it in two or three places for them.
- You text them their numbers the next day.

Don't promise anything else. No payments, no verified accounts, no ID
checks: none of those are built.

### The demo parties: take them off the map

**Done 2026-12-20:** the 10 demo parties, their hosts and clans moved to
metro Detroit (migration 00027): made-up venues ("Pixel Arcade Bar",
"Level Up Gaming Lounge", "Brew & Board Café", "Meeple House Games Café",
"The Corner Booth"), street-level addresses, Detroit time. Check that none
of those names match a real Detroit-area business before launch.

- That fixes the wrong city and the real-business problem, and it's good
  for screenshots and testing on a Detroit map.
- It **doesn't** fix the core problem: once real people arrive, a lonely
  guest can RSVP to a Ferndale party that will never happen. So still hide
  them at launch.

| Option | Verdict |
| --- | --- |
| Leave the (now Detroit) demos visible at launch | **No.** Made-up venues avoid sending people to a real business, but they're still made-up listings with made-up RSVPs and reviews, shown next to real parties. A user who RSVPs gets nothing, and that's the kind of trust you can't win back. |
| Keep them, plus an "Example party" label | Acceptable as a fallback if you want the map to look busy during week 1. **Needs build** (a label on cards and the party page). |
| **Hide them from Discover, the map and the landing page at launch; pages stay reachable by link** | **Recommended.** The app tells the truth, and the demo accounts and pages stay available for testing and for showing people what a party looks like. |

**Why "hide", not "delete":** the production test suite (`e2e/core-loop.spec.ts`)
opens demo party #1 ("Smash Ultimate Weekly", Pixel Arcade Bar, "Detroit, MI")
by its link. Deleting the demos breaks those tests.

**How (needs build / data work):**

- Easiest: when invite-only parties ship (already planned in the Fable
  brief), mark the 10 demo parties invite-only. They drop off the map and
  their links keep working.
- If launch comes first: a small filter that leaves the fixed demo IDs out
  of Discover, the map and the "For you" rail.
- Keep the nightly `refresh-demo-parties` job running, so the hidden pages
  don't age into the past and fail the tests.

**What fills the map instead:** an empty map already shows a "Be the first
to host one" card. That's honest and fine. On top of that, you host 2 or 3
real parties in week 1 and recruit 2 or 3 organizer hosts before you post
anywhere public.

---

## 2. Channels

**Anything named here is a type or a well-known public place. Check every
one before you post. ✓ = verify** (group names, rules and whether the group
is still active).

### Online

| Channel | How to approach | Notes |
| --- | --- | --- |
| **start.gg** (tournament listings) | Search for Michigan or Detroit Smash and fighting-game events, note the weekly locals and DM the organizer. | The best source of hosts. Organizers are public and already run weekly nights. |
| **Subreddits:** r/Detroit, r/AnnArbor, r/Michigan, r/umich, r/WayneState ✓; suburb subs such as Royal Oak, Ferndale and Dearborn ✓ | **Read each sub's self-promotion rule, then message the mods first.** Post a specific party, not "check out my app". | Link to a party page, not the homepage. Party pages are public; Discover needs sign-in. |
| **Discord servers** (Michigan Smash/FGC, local board game groups, campus servers) ✓ | Ask the admin before posting. Offer to post only real parties in an events channel, never ads. | The rich preview is the best-looking thing about Spuds. Let it do the work. |
| **Meetup and Facebook groups** (board games, "new in Detroit", "20s and 30s social") ✓ | Organizers there are hosts, not an audience. DM the organizer; don't post. | Many Meetup organizers pay for Meetup. "Free RSVPs and a waitlist" lands well. |

### In person

| Place | How | Notes |
| --- | --- | --- |
| **Game stores with tabletop or card nights** (Ferndale, Royal Oak, Ann Arbor, Dearborn) ✓ | Go on a game night, talk to whoever runs it, and offer to list their next one. | Public place, low risk, regulars who'd come back weekly. |
| **Board game cafés and barcades** ✓ | Go on a quiet weeknight, ask for the manager, and use the venue message below. | Their slow nights are your pitch. |
| **Campus clubs:** University of Michigan, Wayne State, Oakland University, UM-Dearborn, Eastern Michigan, Lawrence Tech ✓ | Email or DM club officers in the first two weeks of winter term (early January ✓). | Ask for one open night a month, not a takeover of their meetings. |
| **Sports bars** (Lions playoff games) ✓ | Ask if you can list a watch party there. | Secondary. Keep it to big games. |

---

## 3. Ready-to-send copy

Short, honest, no claims beyond what's built. Swap the `[brackets]`.
"Parties", never "events".

### A. DM to a community organizer (Discord, start.gg, Meetup)

> Hey [name], I'm Chris. I live in [area] and I'm building Spuds, a free site
> for in-person game nights. I saw you run [Tuesday Smash at X].
>
> Would you try listing your next one on it? You get a party page that
> unfurls nicely in Discord, RSVPs with a waitlist, and a count of who
> viewed it, who's coming and who keeps coming back. You can set it to
> repeat every week.
>
> I'll set it up with you in 10 minutes and come to the night. If it's not
> useful, no hard feelings. getspuds.com

### B. Message to a venue (in person or email)

> Hi, I'm Chris, a local. I run Spuds (getspuds.com), a free site where
> people in metro Detroit find in-person game nights.
>
> I'd like to list a [board game / Smash / Mario Kart] night here on a slow
> evening, maybe [Wednesday]. People RSVP on the site, so you'll know
> roughly how many are coming. It costs you nothing, and I'll be there and
> bring people.
>
> Could we try one night in the next two weeks?

### C. Reddit or Discord post (always about one real party)

> **Title:** Casual Mario Kart + Smash night in Ferndale, Thu 7pm, beginners welcome
>
> I'm hosting a low-key game night at [venue] this Thursday, 7 to 10.
> Switch, four controllers, snacks. Bring a controller if you have one. No
> skill needed; I'm mediocre.
>
> 8 spots. RSVP here so I know how many are coming: [party link]
>
> (I'm building the site the link goes to, Spuds, for finding game nights
> around here. Happy to answer questions.)

Always say you built it. Hiding it gets posts removed and burns the
channel.

### D. "Host your first party" pitch (to a guest who just came to one)

> Glad you came Thursday. If you ever want to host one, at a café or your
> place, it takes about two minutes on Spuds. Your address stays private
> until people are confirmed. You can approve each guest yourself, and set
> it to repeat every week so you only do it once. Want me to help set up the
> first one?

### E. Follow-up (to a host, the day after their party)

> Thanks for hosting last night! Your page got [N] views and [N] RSVPs, and
> [N] people showed up. You can see the numbers under Profile, Hosting.
> Want to make it weekly? It's one tap, and anyone who came last time gets
> told when the next one opens.

---

## 4. The loops to lean on (all live)

| Loop | What it does | How to use it at launch |
| --- | --- | --- |
| **Shared party links with rich previews** | Logged-out friends see the whole party, except the street address and attendee names. | Every post links a party page. Hosts land on the share page right after publishing; tell them to send it to at least 2 chats. |
| **"Who invited you" links** | A guest's share link shows "[Name] invited you", and the preview title changes too. | Guests land on the share page after RSVP. Ask your first guests to forward it to one friend. Friend-of-friend is how this grows. |
| **Repeating parties** | The next party is created automatically, and past guests are told. | Push every organizer host toward weekly. It's the strongest repeat-guest driver you have. |
| **After-party crew page** | "Who did you play with?", with Follow and Message, plus a next-day nudge. | Remind guests at the end of the night: "Follow each other on Spuds so you get told about the next one." |
| **"Your people are going" alerts** | Followers get told when you RSVP. | Kicks in once follows exist, so the crew page feeds it. |
| **Waitlist with auto-promote** | Full parties keep a line, and people move up automatically. | Cap the first parties a bit low (6 to 10). A full party with a waitlist looks alive, and the next one fills faster. |
| **Check-in** | The host ticks off who came. | This is your only real attendance number. Ask every host to do it. |

### Host checklist for a first party (send it as a text)

1. **Public place for your first one** if you can: café, game store or bar.
2. Pick a weeknight, 7 to 10 pm, at least **5 days out**.
3. **Name the game in the title:** "Mario Kart + Smash night", not "Game night".
4. Cap it at **6 to 10**. Small is easier, and full looks good.
5. Mark it **beginner-friendly** in the description, and say what to bring.
6. **Home party?** Choose "Request to join" and approve each person.
7. After publishing, **share the link in 2 or more group chats or Discords**,
   and ask one friend to come so you're not alone.
8. Post in the party chat the day before: "See you tomorrow, I'll be at
   the front."
9. At the party, **check people in** on the host dashboard.
10. Next day, **set it to repeat** if it went well.

---

## 5. Four-week calendar (about 6 to 8 hours a week)

**Launch date: tentative, not set.** Week 1 starts whenever Chris picks a
date. Before then is prep only: the section 0 dashboard jobs, the
demo-party decision, and a list of 30 organizers and venues. Campus groups
and most organizers are quiet over holiday breaks.

| Week | Focus | Chris does | Done when |
| --- | --- | --- | --- |
| **1** | Supply | Host 2 parties yourself (one gaming, one tabletop). DM 15 organizers (copy A). Visit 3 venues or game stores (copy B). | 2 of your parties are live, and 3 hosts say yes |
| **2** | First outside parties | Set up and attend the first 3 outside-hosted parties. Email campus club officers. Post 1 party in 1 subreddit and 2 Discords (copy C). Text each host the next day (copy E). | 5 hosts, 8 or more parties held, 30 RSVPs |
| **3** | Repeats and second area | Get every good host onto weekly. Pitch guests to host (copy D). Recruit 3 more hosts. Start the second area if the first has 5 or more parties a week. Optional: one Lions playoff watch party ✓. | 8 hosts, 3 weekly series, 60 RSVPs |
| **4** | Review and write it down | Interview 3 hosts and 3 guests (15 minutes each). Run the section 6 queries. Write the playbook (below). Fill the gaps to 10 hosts. | 10 hosts, 100 guests, playbook drafted |

**If you only have 3 hours in a week:** skip posting and spend it all on
hosts and showing up. Supply is the bottleneck.

### The playbook to write in week 4 (for the next city)

- Which host type said yes most often, and which DM got replies.
- Which channel brought RSVPs (Vercel Analytics referrers).
- Time from first DM to first party.
- What made a first party fail.
- The checklist and copy, updated with what you learned.

---

## 6. Metrics

### The funnel, with starting targets

The rates are guesses to start with. Revise them after week 2. Confidence: low.

| Step | Target rate | What 100 guests needs | Measurable today? |
| --- | --- | --- | --- |
| Party link view (unique) | — | about 670 | **Yes:** host analytics and `party_views` |
| View → signup | 25% | about 170 | Partly. Signups are counted, but which link brought them isn't stored (**needs build**) |
| Signup → RSVP going | 60% | **100 guests** | **Yes:** `event_attendees` |
| RSVP → showed up | 60% | about 60 | **Yes, if hosts check people in** |
| Showed up → came again within 4 weeks | 40% | about 24 | **Yes:** check-ins across parties |
| Host → second party | 70% | 7 of 10 | **Yes** |

**North star for the launch:** parties held per week in the starting area,
with at least 3 people checked in. That one number captures both supply and
whether people actually showed up.

With this little traffic, **don't run A/B tests.** You won't get a
trustworthy answer. Compare week over week, and lean on your strength:
watch three new hosts create a party over their shoulder and note where
they hesitate.

### Queries you can paste into the Supabase SQL editor

Real people only (leaves out the demo accounts):

```sql
-- Real signups per week
select date_trunc('week', u.created_at) as week, count(*)
from auth.users u
where u.email not like '%@demo.getspuds.com'
group by 1 order by 1;

-- Real hosts and parties held (published or completed, already started)
select count(distinct e.host_id) as hosts, count(*) as parties
from public.events e
join auth.users u on u.id = e.host_id
where u.email not like '%@demo.getspuds.com'
  and e.status in ('published', 'completed')
  and e.start_time < now();

-- Real guests going, and how many were checked in
select count(distinct a.user_id) as guests_going,
       count(distinct a.user_id) filter (where a.checked_in_at is not null) as showed_up
from public.event_attendees a
join auth.users u on u.id = a.user_id
where u.email not like '%@demo.getspuds.com'
  and a.status = 'going';

-- Repeat guests: checked in at 2 or more parties
select count(*) from (
  select a.user_id
  from public.event_attendees a
  where a.checked_in_at is not null
  group by a.user_id having count(*) >= 2
) r;

-- Unique views per real party
select e.title, count(v.*) as views
from public.events e
join auth.users u on u.id = e.host_id
left join public.party_views v on v.event_id = e.id
where u.email not like '%@demo.getspuds.com'
group by e.id, e.title order by views desc;
```

### What needs build to measure properly

**Built 2026-12-21 (launch pack Part C):** who invited each new member is now saved, and the `/admin` numbers page shows these queries week by week. See `HANDOFF.md`.

- **Store who invited a new user and which party they first landed on**
  (the `?from=` invite already survives sign-up but isn't saved). This
  unlocks link → signup and "who brings the most people".
- A small weekly email or page with the numbers above, so you're not
  running SQL on your phone.

---

## 7. Risks and what to do about them

| Risk | How likely | What to do (with what exists today) |
| --- | --- | --- |
| **Safety at home parties.** Spuds has no verified accounts or ID checks, and 18+ is a rule, not something the app checks. | Low at first, high impact | First 2 weeks: public venues only. Home hosts must use **Request to join**. The address stays private until confirmed, host profiles show reviews, and report and block are live. Recruit home hosts you've met at a party. Set `REPORTS_EMAIL` and answer reports the same day. |
| **Empty map** | High | Start in one small area. Hide the demo parties. Host your own parties. Don't post publicly until 5 or more parties are live. The "Be the first to host one" card covers empty areas honestly. |
| **Flaky hosts** (cancel, or never publish) | Medium | Start with organizers who already run weekly nights. Set it up with them. Use repeating parties so it's one decision, not one per week. Cancelling frees waitlisted guests automatically. |
| **Guests no-show** | High (free parties often lose 30 to 50%) | Turn on the reminder email (section 0). Host posts in party chat the day before. Waitlists. Small caps. |
| **First party is awkward or nobody talks** | Medium | Pick games that structure the night (Mario Kart, Jackbox-style party games, beginner board games). The host greets everyone. Party chat lets people say hi first. |
| **App goes down** | Certain on the free tier after an idle week | Supabase Pro before launch. |
| **Subreddit or Discord bans for self-promotion** | Medium | Ask mods first, say you built it, post one real party at a time. |
| **Venue parties hide the street address** | Low | By design, even public venues hide the street address until RSVP; the venue name still shows. If guests find it odd, put the cross-streets in the description. |

---

## 8. Small product changes that would help launch most (all needs build)

Ranked by impact on getting the first 10 hosts and 100 guests. This leaves
out work already assigned elsewhere: automated tests, the security audit,
invite-only parties, add to calendar, the "your game" map marker and the
install prompt.

| Rank | Change | Why it matters | Size |
| --- | --- | --- | --- |
| 1 | **Hide the demo parties** from Discover, the map, the "For you" rail and the landing page; keep their pages reachable for the e2e tests (or use invite-only once it ships) | Honest map: nobody RSVPs to a party that won't happen. | Small (data plus a filter) |
| 2 | ~~**Make Detroit the default instead of Chicago**~~ **Done 2026-12-20**: map fallback, example text and time-zone defaults are now Detroit. | | |
| 3 | **Save who invited each new user and their first party** | The only way to know which links and hosts bring people. Also lets you thank top inviters. | Small to medium |
| 4 | **A public "parties near Detroit" list** (logged-out view of upcoming parties in the starting area) | Reddit and venue posts can link one page that shows "this is real" before asking for sign-up. Discover is sign-in only today. | Medium |
| 5 | **Safety, Terms and Privacy pages** | Venues, campus officers and Reddit mods will ask. Safety should only describe what's built: private address, Request to join, reviews, report and block. | Small (copy) plus a legal review of Terms |
| 6 | **"Share again" nudge for hosts** with few RSVPs 3 days before the party (in-app, not email) | Most parties that fail never got shared beyond one chat | Small |
| 7 | **"Example party" label** | Only if you choose to keep demos visible instead of hiding them | Small |
| 8 | **A simple weekly numbers page for you** (the section 6 queries) | Saves running SQL on your phone | Medium |

---

## Decisions for Chris

1. **Starting area:** the Woodward corridor (Ferndale, Royal Oak, Midtown)
   or Ann Arbor. My default is wherever you live; otherwise the Woodward
   corridor.
2. **Demo parties:** apply 00027 (move them to Detroit), then hide them at launch (recommended), or label them as examples.
3. **Supabase Pro:** yes before launch? (Recommended.)
4. **Launch start date:** tentative. Pick a Monday once section 0 is done.
5. **Home parties:** wait until week 2 and require Request to join?
   (Recommended.)
6. **Lions playoff watch parties:** use them as a seasonal hook, or keep
   launch purely gaming?
