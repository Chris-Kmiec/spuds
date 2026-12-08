# Spuds — Competitive Analysis

_December 2026. Compiled from public web sources; see "Confidence & caveats" at the end._

---

## 1. TL;DR

- **Nobody owns "IRL video game nights with people nearby."** Every direct competitor I found is either
  **tabletop-only** (Played Together, GatherRound, LocalMeeple, BGSC, etc.), **online-only** (GamerLink,
  GameTree, Noobly), or **competitive-tournament** (start.gg). A search specifically for "host an
  in-person video game party with strangers nearby" returned no product that does it. That gap is
  Spuds' clearest opening.
- **The real incumbents are general-purpose tools, not startups.** Today a Chicago Smash night is
  organized on **Discord + a start.gg bracket + a group chat**, and a board-game night on **Meetup or a
  store's Discord**. Spuds competes with "good enough" habits more than with any one company.
- **The well-funded threats are horizontal.** **Partiful** (added ticketing June 2026, plus a public
  Explore feed and organizer profiles), **Posh** ($37M Series B, March 2026, explicitly targeting the
  "what are we doing tonight?" problem), and **Bending Spoons**, which now owns both **Meetup** and
  **Eventbrite** (~$500M deal). None is gaming-specific, but any could make "game night" a category.
- **The friendship economy validates the thesis.** Timeleft (3–4M users claimed), Pie, 222, and the
  relaunched Bumble BFF show people pay for and use apps to meet strangers IRL. Spuds' angle, "the
  shared game *is* the icebreaker," is a sharper hook than personality-matched dinners.
- **The biggest risks are liquidity and safety, not features.** The category is full of small apps
  that never reached density in any city. The cautionary tale is **IRL** (raised ~$170M, shut down in 2023
  after most of its "users" turned out to be bots, per its board and the SEC).

---

## 2. What Spuds is (for framing)

From `spuds_product_description`, `README.md`, and `HANDOFF.md`:

| Dimension | Spuds today |
| --- | --- |
| Pitch | "Eventbrite × Airbnb for gamers": host or join casual in-person gaming parties nearby. "Find your player two." |
| Party types | Video games · Tabletop games · TV and movies |
| Positioning choices | **Casual-first** (skill level removed), "parties" not "events", price shown only on the detail page |
| Supply | Home hosts (living rooms, garages), cafés, small venues |
| Trust | Host ratings and reviews, verification signals, follows, badges, address limited to city for logged-out viewers |
| Social layer | Gaming-identity onboarding (games, platforms, play style, availability), communities, realtime party chat, DMs |
| Growth loop | Public, shareable party pages with rich Discord and iMessage previews; Discord OAuth |
| Built | Map view (Mapbox), waitlist auto-promotion, email notifications (Resend), photos |
| Not yet built | Payments, calendar sync, recurring parties, check-in, AI recommendations |

Spuds sits where four markets overlap: **event hosting**, **friendship-making**, **gamer matchmaking**,
and **local gaming venues**. That is why competitors come from so many directions.

---

## 3. Landscape map

```
                       GAMING-SPECIFIC
                              ▲
   GamerLink · GameTree       │      start.gg · Wizards EventLink
   Noobly · Teamplay          │      Play! Pokémon locator · Campfire
   Parsec Party Finder        │      StartPlaying (paid GMs)
                              │      Played Together · GatherRound · LocalMeeple
                              │      BGSC · NOTBOARD · Lets Game
   ONLINE ◄───────────────────┼───────────────────────► IN-PERSON
                              │              ★ SPUDS (video + tabletop + watch)
   Discord (servers/events)   │      Meetup · Eventbrite · Facebook Events
                              │      Partiful · Luma · Posh
                              │      Timeleft · Pie · 222 · Bumble BFF · Hoot Me
                              ▼
                        GENERAL-PURPOSE
```

The top-right quadrant (gaming-specific and in person) holds tournament tools, publisher locators
for card games, and tabletop finders. **No consumer brand there is built around video games or casual
hosting.**

---

## 4. Competitor deep dives

### Tier 1: Direct competitors (IRL game-night discovery apps)

These are closest in concept. Almost all are small, tabletop-first, and I couldn't confirm funding or
user counts for any of them.

| Product | What it does | Overlap with Spuds | Gap vs Spuds |
| --- | --- | --- | --- |
| **Played Together** | Free app: find local board game nights, RSVP to weekly store and café nights, or host your own; discover game stores | High (host + RSVP + discover) | Board games only; store-centric |
| **GatherRound** | Find and join local game nights; host at home or at local spots. Small one-person studio (Ninety2 LLC, Virginia) | High | Tabletop-only, indie scale |
| **Tabletop Together** | Discover public and private game nights | Medium-high | Tabletop-only |
| **LocalMeeple** | Free map of tabletop gamers and meetups; no account needed to browse | Medium (map discovery) | No hosting depth or trust layer |
| **Lets Game** (Android) | Lists board game nights, RPG sessions, and meetups by city, with push alerts for new ones | Medium | Listings, not a host platform |
| **NOTBOARD** | Bar-based board game meetups sorted by soonest | Medium | Venue-only, tabletop |
| **Tabletop Social (Buddieboard)** | Connect with nearby players, find events, organize sessions | Medium | Tabletop |
| **BGSC (Board Game Social Club)** | "Meet people in real life through games": board games and RPGs, freemium with Premium subscription, plus corporate team-building | High on *mission* | Tabletop and RPG; monetizes via subscription |
| **MeepleUp / Meeple Meet / MeepleMatch** | Small board-game matchmaking apps | Low-medium | Tabletop, minimal traction signals |

**Takeaways**
- Tabletop has **five to ten scrappy look-alikes**, which means a crowded but fragmented niche. Spuds'
  "Tabletop games" party type will compete head-on with these, mostly on design quality and
  local density.
- **Video games are wide open.** The closest products are tournament tools (start.gg) and
  online LFG apps. Spuds' differentiation should lead with couch co-op, Smash and Mario Kart nights,
  retro-console nights, and LAN-style hangouts.
- BGSC's **freemium subscription** and **corporate team-building** lines are worth watching as
  monetization patterns.

### Tier 2: Horizontal event and community platforms (the incumbents)

| Player | Status (2026) | Why it matters to Spuds |
| --- | --- | --- |
| **Discord** | Where virtually every local gaming scene already lives. Stores (e.g. Game Kastle) post their event calendars there; game taverns use servers to "form groups to play in person." | **The #1 real competitor and the #1 channel.** Spuds is already Discord-native (OAuth, link previews). The pitch to a scene organizer has to be "Spuds makes your Discord better," not "leave Discord." |
| **Meetup** | Owned by **Bending Spoons** since 2024. New mobile app (Dec 2025). The 2026 roadmap focuses on organizer-to-member closeness and "confidence to show up." Organizer pricing is changing for the first time since 2019; Standard and PRO tiers exist. | Default home for recurring board-game and gaming groups. **Organizer fees are a known pain point**, and a free Spuds alternative for organizers is a credible wedge. |
| **Eventbrite** | Bending Spoons agreed to buy it in Dec 2025 (~$500M, $4.50/share; expected close H1 2026). Revenue has been flat at ~$325M. Plans mentioned include AI event creation and secondary ticketing. | Paid and ticketed gaming events (tournaments, conventions). It is not built for 8-person living-room parties. Bending Spoons' cost-cutting playbook tends to **leave community features stale**, which is an opening. |
| **Facebook Groups and Events** | Still used by older local groups and some cafés | Declining with Gen Z gamers; weak on discovery outside your network. |

### Tier 3: Social invite and event-page tools (Gen Z's default party stack)

| Player | Status (2026) | Threat level |
| --- | --- | --- |
| **Partiful** | ~$27M raised (2022 Series A at ~$140M valuation); reports of ~32M monthly visits and ~125 employees. **Ticketing launched June 2, 2026** (free and paid tiers, capacity, promo codes). Has an **Explore** curated feed of public events, mutuals-attending signals, SEO-indexed public pages, and **organizer profiles** with followers (Nov 2026). | **High.** It now has nearly Spuds' entire host toolkit: shareable page, RSVP, capacity, discovery, host following, paid tickets. Its weakness is that it's built for *friends-of-friends*, with no gaming identity, no safety model for strangers entering a home, and no game, platform, or gear metadata. |
| **Posh** | **$37M Series B (Mar 2026)** led by FirstMark; ~$64–67M total. Explicitly going after the "what are we doing tonight?" discovery problem with AI tooling for organizers. | Medium. Skews nightlife and ticketed events. If it builds category discovery, "game night" could become a vertical. |
| **Luma** | Event page, RSVP, and ticketing. Free tier with unlimited events; **5% fee on paid events**; a "Plus" tier (~$59/mo, per a third party) removes the fee. Strong with tech and professional communities. | Low-medium. Not consumer-gaming oriented, but a pricing benchmark. |

**Takeaway:** these products have taught users that an event page should be beautiful, shareable,
and instant. Spuds' share screen and rich previews meet that bar. The defensible difference is
**stranger-safe, gaming-specific context**: who's hosting, what's being played, on which platform,
what to bring, and whether the address is safe to reveal.

### Tier 4: "Make friends IRL" apps

| App | Model | Relevance |
| --- | --- | --- |
| **Timeleft** | Matches strangers into weekly group dinners (algorithm on age, gender, personality). Claims 3–4M users in 200–250+ cities. | Shows huge demand for *structured* stranger meetups, and that people will pay a subscription for it. |
| **Pie** | Personality quiz, then groups of 6 at events, then a group chat. ~$11.5M Series A (Forerunner, 2024); some reports say $24M total. Founded by Andy Dunn (Bonobos). | Its "small group + pre-event chat" pattern is very close to Spuds' party chat. |
| **222** | Curated small-group outings | Same thesis |
| **Bumble BFF** | Relaunched Sept 2025 on the acquired **Geneva** community platform, with a focus on friend groups and communities; discovery was due back by Feb 2026 | Big-brand distribution; could add interest-based groups like gaming. |
| **Friended, Hoot Me** | General IRL meetup apps; Hoot Me already lists "gaming and board game nights" pages per city (e.g. LA) | SEO-driven local event aggregation is a tactic Spuds can copy. |

**Takeaway:** a common criticism of these apps is "how does that encourage connection when you meet
new strangers each week?" Spuds' **shared activity + repeat hosts + communities** directly answers
it. Its core loop (Attend → Connect → **Return** → Host) is built for repeat ties, not one-off dinners.
That should be core to positioning: *"Friendship apps give you strangers. Spuds gives you a game
night you'll come back to."*

### Tier 5: Online gamer matchmaking (LFG)

**GamerLink** (300+ games), **GameTree** (personality- and toxicity-matched, Discord bot "Scout"),
**Noobly**, **Teamplay.gg**, **PlayerFinder**, **Gamee** (Japan), and **Parsec Party Finder**.

- These own the "find your player two" *emotion*, but **online only**. GameTree's matching on
  communication style and toxicity tolerance is worth borrowing for Spuds' play-style onboarding.
- **Risk:** any of them adding a "near me / meet up" toggle would put them in Spuds' lane with an
  existing user base. **Opportunity:** they are possible partners, since online duos who live nearby are
  ideal first Spuds guests.

### Tier 6: Publisher and organized-play ecosystems

| Player | What it is | Relevance |
| --- | --- | --- |
| **start.gg** | De facto platform for fighting-game and Smash events, from Evo to thousands of local weeklies. Launched iOS and Android apps in 2026. | Owns *competitive* local gaming. Spuds deliberately removed tournaments and skill level, so this is a **complement**. Casual players at a Smash weekly are a natural Spuds audience for "after-hours" or friendlies nights. |
| **Wizards Store & Event Locator / EventLink** | Every Wizards Play Network store's Magic and D&D events appear automatically; players can enroll by QR code (Oct 2026) or favorite a store in the Companion app | Locks in TCG and D&D store play. Spuds shouldn't fight it. |
| **Play! Pokémon Event Locator** | Zip-code search for Pokémon leagues, League Challenges and Cups at local stores | Same as above |
| **Campfire (Scopely, ex-Niantic)** | Social and meetup app for Pokémon GO and other AR games. Required for the GO Fest 2026 map. Scopely bought Niantic's games business in May 2025. | Proof that a **publisher-run IRL meetup layer** works at scale. If a console maker (e.g. Nintendo) did the same for local play, it would be the biggest platform threat. |

### Tier 7: Paid hosting marketplaces

**StartPlaying**: a marketplace for professional Game Masters (D&D, Pathfinder). $6.5M seed. Average
session $15–20; ~15% platform fee; taking payment off-platform is banned; ran Onyx Path's June 2026
convention.

- This is the **best monetization template** for Spuds' planned payments: hosts set their own prices, the
  platform takes a cut, and the fee is justified by discovery (ads and SEO) and trust.
- It's mostly **online play**; in-person GMs are a niche Spuds could court as tabletop "pro hosts."

### Tier 8: Physical venues (both competitor and supply)

- **Board game cafés.** Snakes & Lattes (founded Toronto 2010, now about five locations) started the
  western trend. Market estimates (~$1.2B global, ~9% CAGR) come from low-quality reports, but closures
  in 2026 (e.g. Next Level in Mountain View, citing rent and labor) show venue margins are thin.
- **LAN centers and gaming bars.** Run on software like **ggLeap/ggRock** (ggCircuit). Team Liquid is
  reportedly opening **22 PC-bang locations in Europe**. Hybrid bar + LAN + couch-gaming venues are
  spreading (e.g. LevelTap Liverpool, BrookLAN Brooklyn).
- **Implication:** venues need to fill seats on slow nights, which is exactly the host job Spuds already
  serves. **Venues are the fastest route to liquidity**: reliable weekly supply, no home-safety
  concern, and built-in gear. Treat them as a supply partner and a B2B revenue line (promoted parties,
  venue tools).

### Tier 9: Complements, not competitors

- **Phone-as-controller party games** (Couch Royale, Couch Party, Gaming Couch, AirConsole, Play
  Friends): they remove the "bring 4 controllers" problem. They could be a "No controllers needed"
  party tag or a partnership.
- **Steam Remote Play Together, Parsec**: online-only and out of scope, though they show that couch co-op demand is real.

### Cautionary tale: IRL (2016–2023)

IRL began as a tool for **finding real-world events**, pivoted into messaging, raised ~$170M
(SoftBank and others), and shut down in 2023 after its board concluded ~95% of users were bots. The SEC
charged the founder in 2024; the founders dispute this. **Lessons for Spuds:** (1) paid-install growth
does not create real-world liquidity; (2) investors will diligence *real attendance*, so
build the attendance check-in already on the roadmap early; (3) stay focused on events and don't drift into
generic social.

---

## 5. Feature comparison matrix

✅ = core strength · ◐ = partial · — = absent

| | Spuds | Partiful | Meetup | Discord | start.gg | Played Together / GatherRound | Timeleft / Pie | GamerLink / GameTree | StartPlaying |
|---|---|---|---|---|---|---|---|---|---|
| In-person focus | ✅ | ✅ | ✅ | ◐ | ✅ | ✅ | ✅ | — | ◐ |
| Video-game specific | ✅ | — | — | ◐ | ✅ (competitive) | — | — | ✅ | — |
| Tabletop | ✅ | — | ◐ | ◐ | — | ✅ | — | — | ✅ |
| Discover strangers' events nearby | ✅ | ◐ (Explore) | ✅ | — | ◐ | ✅ | ✅ (matched) | — | ✅ |
| Map view | ✅ | — | ◐ | — | — | ◐ | — | — | — |
| Gaming identity (games, platforms, style) | ✅ | — | — | ◐ | ◐ | ◐ | — | ✅ | ◐ |
| Host ratings and reviews | ✅ | — | ◐ | — | — | ? | — | ◐ | ✅ |
| Home-host safety (address reveal) | ◐ (open item) | — | — | — | — | ? | n/a | n/a | n/a |
| Waitlist + auto-promote | ✅ | ◐ | ✅ | — | ✅ | ? | n/a | — | — |
| Event chat | ✅ | ◐ | ✅ | ✅ | — | ? | ✅ | ✅ | ◐ |
| Recurring groups / communities | ◐ | ◐ | ✅ | ✅ | ◐ | ◐ | — | ◐ | ◐ |
| Paid tickets / cost-share | — (planned) | ✅ | ◐ | — | ✅ | — | ✅ (subscription) | ◐ | ✅ |
| Calendar sync | — (planned) | ✅ | ✅ | ◐ | ◐ | ? | ✅ | — | ✅ |
| Shareable rich link previews | ✅ | ✅ | ◐ | n/a | ◐ | ? | — | — | ◐ |

---

## 6. Where Spuds can win (whitespace)

1. **Casual in-person video gaming.** No product owns "Mario Kart Friday at someone's place" or
   "retro N64 night." Lead with it in copy, SEO, and the seed city. Treat tabletop and watch parties as
   expansion types, not the headline, because tabletop is where the look-alikes crowd in.
2. **Stranger-safe home hosting.** Partiful assumes you know the guests; Meetup assumes public venues.
   Spuds can be *the* trusted way to let gamers you haven't met into your living room. That makes the
   HANDOFF open item ("exact address visible to any signed-in user") a **competitive priority, not
   a nice-to-have**: gate it to accepted RSVPs for home parties, as the original spec intended.
3. **Repeat ties over one-off matches.** Attend → Return → Host is Spuds' answer to the "new
   strangers every week" problem in friendship apps. Repeat-guest stats, host follows, and communities
   are the moat. Make them visible ("You've played with Dana 3 times").
4. **Gaming identity as a social graph.** Games, platforms, play style, and availability are
   data Partiful, Meetup, and Timeleft don't have. That data makes "For you" recommendations and "people
   like you are going" signals possible that horizontal tools can't copy cheaply.
5. **Layering onto Discord instead of competing with it.** Scenes already live there. A Discord bot or
   integration (post a Spuds party to a server, RSVP from Discord, sync attendees to a role) would turn
   the incumbent into the distribution channel.

---

## 7. Threat ranking (next 12–24 months)

| # | Threat | Likelihood | Impact | Why |
|---|---|---|---|---|
| 1 | **Status quo (Discord + group chat + start.gg)** | Certain | High | Free, already installed, "good enough." The main enemy is inertia. |
| 2 | **Partiful adds interest categories to Explore** | Medium | High | Has the users, the host tools, and now paid tickets. One "Game night" category would take Spuds' casual host. |
| 3 | **Meetup (Bending Spoons) improves discovery and lowers organizer pricing** | Medium | Medium | Already hosts most recurring game-night groups; a pricing change could remove Spuds' wedge. |
| 4 | **A gaming LFG app adds IRL meetups** | Low-medium | Medium | Existing gamer audience, but no IRL or safety DNA. |
| 5 | **A platform holder or publisher ships a local-play social layer** (Campfire-style) | Low | Very high | Nintendo especially. Would legitimize the category, but crowd out independents. |
| 6 | **Tabletop look-alikes reach density in a city first** | Medium | Low-medium | Fragmented and underfunded, but they could win specific cities. |

---

## 8. Strategic recommendations

**Positioning**
- Lead with **"IRL video game nights"**, with tabletop and watch parties second. Suggested line: *"Couch
  co-op with people who live nearby."*
- Counter-position against friendship apps: *"Not a dinner with strangers. A game night with your
  future regulars."*

**Liquidity (the real battle)**
- **One city at a time.** Seed data is already Chicago; get to ~2+ parties per week within 10 miles
  before expanding (that is the spec's own "liquidity" metric).
- **Venues first, homes second.** Sign gaming bars, LAN centers, and board-game cafés as anchor hosts with
  recurring weekly parties. They supply reliably and carry no home-safety risk.
- **Recruit scene organizers from Discord, start.gg weeklies, and Meetup groups.** Offer free tools, an
  easy import, and a Discord bot. Meetup's organizer fees are a ready-made pitch.

**Product (in priority order, mapped to the roadmap)**
1. **Address gating for home parties** (HANDOFF open item). This is core to the trust story.
2. **Attendance check-in.** It feeds real trust signals and the investor-grade "real attendance" metric
   that the IRL story shows matters.
3. **Recurring parties and calendar sync.** Partiful and Meetup both have them, and weekly game nights are the
   core use case.
4. **Discord integration** beyond OAuth: post to a server, RSVP from Discord, mirror the party chat.
5. **Payments.** Benchmark against Luma (5%), StartPlaying (~15%), and Partiful ticketing. A low cost-share
   fee for home hosts and a venue subscription or promoted-listing fee is likely the cleanest split.
   Keep "price only on detail page" to protect the casual feel.
6. **Safety basics a stranger-in-my-home product needs**: report and block flows plus an admin panel
   (in the MVP spec, not yet listed as built), and optional phone or ID verification for home hosts.

**SEO and content**
- City and game landing pages ("Smash Bros nights in Chicago", "Board game nights in Logan Square")
  modeled on how Hoot Me and Meetup capture "near me" searches. Spuds' public party pages already
  make this feasible.

**Watch list:** Partiful Explore categories, Meetup organizer pricing, Bumble BFF interest groups,
Campfire's expansion beyond Niantic and Scopely titles, start.gg's casual features, and any
Played Together or GatherRound funding.

---

## 8b. Watch parties (TV, movies, sports): gap or not?

**Short answer: in-person gaming is the bigger unmet gap. Sports watching is the opposite: huge demand
that is already well served. Movies and TV are underserved, but mostly because demand from strangers is weak.**

| Category | How common is it? | How well served? | Gap for Spuds |
|---|---|---|---|
| **Sports** | Very. Pre-tournament surveys said 75%+ of 2026 World Cup viewers planned to host or attend a watch party (NIQ); 27% planned to watch at a bar and 24% to host at home (Numerator); only 18% planned to watch alone (Attest). | **Crowded.** Sports bars are the free default. Leagues and teams run bar finders (Premier League USA Bar Finder, Vikings bar finder, American Outlaws chapter bars). A wave of apps appeared around the World Cup: Watch Party Meetup, FanMatch, FanFind, FanGeo, Tailgate, Pitch Party, watchWC. | **Small.** "Find people to watch the game with" is already answered by "go to the bar." |
| **Movies** | Moderate, mostly with friends | Thin: Meetup film clubs, Cinemeet (theater "movie buddy"), Reelhost (home film nights for strangers, Cardiff) | Open, but a weak stranger activity: two hours of silent watching is a poor icebreaker. |
| **TV** (finales, reality shows, awards, premieres) | Common among friends, rare among strangers | Mostly Partiful and group chats | Small niche; works best as recurring weekly series nights inside a community. |
| **Video games in person** | Underserved | Board games have many small apps, competitive play has start.gg, and casual video gaming has **nothing** | **Biggest gap.** |

**Why gaming is the stronger wedge**
1. **The activity is the icebreaker.** Couch co-op forces turn-taking, trash talk, and teamwork.
   Watching is passive.
2. **The host supplies something scarce**, the Airbnb element: a console, four controllers, a big TV,
   a retro collection. For sports, the bar already supplies the screen and the crowd.
3. **No public default venue.** Sports have a bar in every neighborhood; gaming bars and LAN
   centers are rare.
4. **Matching matters.** You need people who play *your* game at *your* vibe, which is exactly what Spuds'
   gaming-identity data is for. Sports fans already self-sort by jersey.

**How to use watch parties anyway**
- Keep "TV and movies" as a **secondary type**, and steer it toward **gamer-adjacent fandom**: esports
  finals (Worlds, Evo, TI), The Game Awards, Nintendo Direct watch-alongs, anime premieres, and game-adaptation
  shows. This keeps the audience and identity data coherent.
- Use **tentpole moments** (Super Bowl, World Cup, a big Nintendo Direct) for **acquisition spikes**,
  but expect weaker retention than weekly game nights.
- Watch parties are a **lower-commitment way in** for new hosts and non-gamer friends. They are a good
  "first party to host" suggestion, but not the headline.
- **Don't fight sports bars head-on.** Sports watch parties are fine to allow, but don't build discovery
  or marketing around them.

## 9. Confidence & caveats

- Small-app details (Played Together, GatherRound, NOTBOARD, Tabletop Together, LocalMeeple, BGSC) come
  from their own marketing pages and app-store listings. Their features, user counts, and traction are
  **unverified**, and I found no funding data for any of them.
- Funding figures differ between trackers (Posh $64M vs $66.8M total; Pie $11.5M vs $24M). Where they conflict, both are
  shown.
- I couldn't confirm the final Meetup organizer prices, the Eventbrite deal closing, or Luma's
  Series A.
- Board-game café market sizes come from low-quality aggregator reports. Treat them as directional only.
- IRL's collapse rests on board findings and SEC allegations, which the founders dispute.

## 10. Sources

- Played Together: https://www.playedtogether.com/
- GatherRound: https://www.gatherround.app/ · https://gatherround-web.pages.dev/about
- Tabletop Together: https://www.tabletop-together.com/
- LocalMeeple: https://localmeeple.com/
- NOTBOARD: https://not-board.com/
- Tabletop Social (Buddieboard): https://buddieboard.com/
- Lets Game: https://play.google.com/store/apps/details?id=info.letsboardgame.letsgame
- Hoot Me (LA gaming nights): https://hootme.app/local/usa/los-angeles/gaming-nights
- BGSC on Product Hunt: https://www.producthunt.com/p/board-game-social-club/meet-people-in-real-life-through-games-bgsc-2
- Meeple Meet: https://apps.apple.com/us/app/meeple-meet/id1583652601
- Meetup organizer pricing: https://www.meetup.com/blog/new-organizer-pricing-key-improvements/
- Meetup 2026 roadmap: https://www.meetup.com/blog/2026-meetup-roadmap/
- Meetup under Bending Spoons: https://www.meetup.com/blog/recent-changes-and-a-look-toward-the-future/
- The Events Calendar on Meetup changes: https://theeventscalendar.com/blog/tips/meetups-changes-and-what-you-can-do-about-them/
- Eventbrite / Bending Spoons: https://www.billboard.com/pro/eventbrite-acquisition-bending-spoons-500-million/ · https://www.techradar.com/pro/bending-spoons-continues-its-spree-of-famous-tech-brands-with-the-eventbrite-deal
- Partiful ticketing: https://partiful.com/blog/post/introducing-ticketing-on-partiful
- Partiful discoverability: https://help.partiful.com/hc/en-us/articles/50122568026651-How-can-I-make-my-events-discoverable
- Partiful (Sacra): https://sacra.com/c/partiful
- Posh Series B: https://fortune.com/2026/03/19/exclusive-posh-lands-37m-series-b-what-are-we-doing-tonight-problem/
- Luma pricing: https://luma.com/pricing
- Luma (Inc.): https://www.inc.com/rebecca-deczynski/meet-the-seven-person-startup-powering-silicon-valleys-event-boom/91408964
- Timeleft: https://apps.apple.com/us/app/-/id6466442949
- Pie funding: https://insider.fitt.co/pie-raises-11-5m-for-irl-friendships/ · https://techcrunch.com/2025/03/04/andy-dunns-new-app-pie-uses-ai-to-help-you-make-friends
- Friendship apps roundup (TechCrunch): https://techcrunch.com/2026/03/14/as-people-look-for-ways-to-make-new-friends-here-are-the-apps-promising-to-help/
- Bumble BFF relaunch: https://techcrunch.com/2025/09/18/bumble-bffs-revamped-app-is-here-focusing-on-friend-groups-and-community-building
- WBUR on friendship apps: https://www.wbur.org/hereandnow/2026/12/02/friendship-apps-222-timeleft
- GamerLink: https://apps.apple.com/uz/app/id974772739
- GameTree: https://apps.apple.com/us/app/gametree-find-gaming-friends/id1181404496 · https://discord.com/servers/gametree-lfg-524219697236017163
- Noobly: https://apps.apple.com/us/app/-/id1587868646
- PlayerFinder: https://apps.apple.com/us/app/playerfinder-lfg-chat-play/id1672325368
- Parsec Party Finder: https://parsec.app/blog/introducing-party-finder-online-matchmaking-for-any-multiplayer-game-84b8085a85bf
- start.gg mobile app: https://www.shacknews.com/article/150350/start-gg-mobile-app
- start.gg (SmashWiki): https://ssbwiki.com/Start.gg
- Wizards Store & Event Locator: https://magic.wizards.com/en/news/feature/find-and-play-magic-with-the-improved-wizards-store-and-event-locator
- EventLink enrollment (Oct 2026): https://wpn.wizards.com/en/news/new-wizards-eventlink-enrollment-option-and-dnd-role-selection
- Play! Pokémon: https://play.pokemon.com/local-tournaments/tcg · https://www.pokemon.com/us/play-pokemon/about
- Campfire: https://www.pocketgamer.biz/niantic-introduces-social-app-campfire · https://pokemongo.com/en/news/know-before-you-go-gofest-2026-in-person-events · https://www.scopely.com/en/news/inside-the-deal-scopely-leaders-reflect-on-the-niantic-games-acquisition-one-year-in
- StartPlaying: https://intercom.help/startplaying/en/articles/8719207-what-is-startplaying · https://intercom.help/startplaying/en/articles/14724019-what-does-the-15-fee-cover · https://startplaying.games/blog/posts/announcing-our-6-5m-series-seed-funding-round
- Snakes & Lattes: https://en.wikipedia.org/wiki/Snakes_%26_Lattes
- Board game café market (low confidence): https://marketintelo.com/report/board-game-cafe-market · https://gitnux.org/board-game-cafe-industry-statistics/
- ggCircuit venues: https://ggcircuit.com/solutions/venues
- Team Liquid PC bangs: https://www.strafe.com/news/read/team-liquid-opens-22-pc-bangs-gaming-cafes-across-europe/
- BrookLAN: https://esports.gg/news/esports/how-brooklan-is-supporting-grassroots-esports-while-staying-sustainable
- Couch Royale: https://couchroyale.com/ · Gaming Couch: https://techpp.com/2026/01/07/gaming-couch-party-game-night/
- Discord community events: https://discord.com/servers/game-kastle-austin-917944191550640188
- Sports watch-party apps: https://play.google.com/store/apps/details?id=com.watchpartymeetup.app · https://fanmatch.app/ · https://apps.apple.com/us/app/fanfind/id6772553454 · https://apps.apple.com/us/app/fangeo-sports/id6768652071 · https://pitchparty.app/ · https://watchwc.com/ · https://www.tailgate.fan/blog/tailgate-watch-party-app-brings-sports-fans-together-wherever-they-are
- League and team bar finders: https://www.premierleague.com/en/usa-bar-finder · https://www.startribune.com/minnesota-vikings-bars-football-game-playoffs-us-california-florida-arizona-colorado-texas-nyc/600241088/ · https://theamericanoutlaws.com/chapters/nashville
- World Cup social viewing: https://smb.thepostsearchlight.com/article/Over-75percent-of-World-Cup-Viewers-Plan-Watch-Parties-Celebrity-Event-Planner-Says-the-Best-Ones-Feel-More-Like-International-Street-Festivals-Than-Living-Rooms/6a4fdc9e16e7610b3c53ddb8 · https://www.numerator.com/?p=43359 · https://www.askattest.com/blog/research/the-home-takeover-why-world-cup-2026-is-a-living-room-event
- Movie nights: https://cardiffjournalism.co.uk/thecardiffian/?p=27712 (Reelhost) · https://apps.apple.com/app/cinemeet/id6753986328
- IRL shutdown and SEC: https://fortune.com/2023/06/25/irl-shutting-down-startup-admits-95-percent-of-messaging-app-users-were-fake/ · https://www.sec.gov/newsroom/press-releases/2024-92
