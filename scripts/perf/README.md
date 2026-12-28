# Measuring what a page costs

Counts every request the app makes to Supabase (server and browser) per
page load, with a reverse proxy in front of the local stack. Used for the
before/after numbers in the performance pass of 2026-12-25.

    npm run db:start
    node scripts/perf/count-proxy.mjs http://127.0.0.1:54321 54399 &
    NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 \
      NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key from .env.test.local> \
      NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3200 npx next build && npx next start --port 3200 &
    node scripts/perf/measure.mjs http://127.0.0.1:3200 http://127.0.0.1:54399 "label"

(Use the ports `npm run db:start` printed; the local API port is in
`.env.test.local`.)

- `count-proxy.mjs`: the proxy. `GET /__counts` returns requests and bytes
  by method and path, `POST /__reset` clears them, `POST /__latency/25`
  adds 25 ms to every response, which stands in for the distance between
  a Vercel function and Supabase and makes request waterfalls visible.
- `measure.mjs`: signs in as the demo user Petey, visits each screen, and
  prints requests per page load. `NO_PREFETCH=1` blocks the browser's
  link prefetches, so the difference shows what prefetching costs.
- `ttfb.mjs <app> <n> <paths…>`: median and p90 response time per path,
  signed in. Run with latency on to count round trips.
- `live-measure.mjs <app> <proxy> <eventId> <seconds>`: requests made while
  a going guest sits on a live party page. Make a party live first in the
  local database (set `start_time` to a few minutes ago).

Set `E2E_CHROMIUM_PATH` if Playwright's own Chromium isn't installed.
