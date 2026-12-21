# Live map: brainstorm (2026-12-19)

Brief: make the Discover map feel like something is happening near you when
parties are around. Everything shown must come from real data (no invented
activity), and nothing can be more precise than the pin offset (150–400 m,
migration 00018).

## Why it feels static today
- Every pin looks identical: a party tonight looks like one in 3 weeks
  (`MapParty` only carries id, title, lat/lng, event_type).
- Parties that have started drop off: Discover filters `start_time >= now`,
  so "live" parties vanish. Needs `end_time > now`.
- No "you" on the map, nothing moves (camera jumps, pins appear at once),
  grey `light-v11` basemap clashes with the cream UI, sparse areas look empty.

## Ideas
Pins and states
1. Time pill under soon pins: "Live", "8 PM", "Sat". (S)
2. Far-off parties (7+ days) shown smaller and fainter. (S)
3. Going-count badge; "Almost full" at 80%+, "Waitlist" when full. (S)
4. "You're going" pin: green ring + check. (S)

Motion
5. Live pulse ring on parties on now or starting within 2 h; only the 3
   nearest pulse. (S)
6. Pins drop in staggered by distance, camera eases to frame them. (S)
7. Warm custom Mapbox basemap (cream light, soil dark, fewer POI labels). (M)

Social
8. Faces of people you've played with who are going (privacy decision
   needed). (M)
9. "Your game" marker for parties with your favourite games. (S) **Built:** a small pink heart at the pin's top-left (clusters too), "you play X" in the pin's screen-reader label, and "You play X" on the selected-party card. Matching is `yourGame()` in `src/lib/map-pins.ts`.

Sparse map
10. Nearest-party chip: "Nearest party tonight: 3.2 mi", tap flies there. (S)
11. Faint dots for parties held nearby in the last 30 days. (M)
12. Empty-area host prompt with Spud. (S)

First load
13. Summary chip: "3 parties near you tonight · 1 live". (S)

Skip for now: heat/glow layers (misleading at ~12 pins, implies precision).

## Recommended first bundle
1 + 3 + 5 + 6 + 13, plus the `end_time` query fix. Then 10 and 12.

### Motion specs
- Live pulse: `::after` ring on `.spuds-marker.is-live`, scale 1→2.2,
  opacity 0.45→0, 2.4s `cubic-bezier(0.22,1,0.36,1)` infinite, phase offset
  `(index % 4) * 0.6s`, colour `spud-300`. Reduced motion: static 3px ring +
  "Live" pill.
- Pins arrive: opacity 0→1, `translateY(-8px) scale(0.6)`→`0 scale(1)` on the
  `spud-bounce` curve, 320ms, 40ms stagger by distance (max 400ms). Camera
  `fitBounds` 700ms ease-out-cubic, once per session. Reduced motion: instant.
- Time pill / badge: pill fades up 4px over 160ms on selection change; badge
  scale 1→1.25→1 over 200ms when the count changes. Reduced motion: opacity.
- Tonight chip: up 8px + fade over 240ms, ~300ms after pins settle; exit
  160ms ease-in. Reduced motion: fade only.

## Open questions
1. Friend faces on pins: mutual follows only, opt-in, or a count ("2 people
   you know")?
2. "Near": 25-mile default, visible map area, or ~5 miles?
3. Past-party dots: could repeated dots narrow down a host's home?

## Test with users
5-second test with and without the bundle; does the pulse read as "happening
now" or as pressure; do history dots/nearest chip make a sparse city feel
used or padded. Metrics: map → party tap-through, same-day RSVPs.
