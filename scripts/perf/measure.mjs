// Measures Supabase API requests per page load through the counting proxy.
// Usage: node measure.mjs <appBase e.g. http://127.0.0.1:3200> <proxyBase e.g. http://127.0.0.1:44399> [label]
// Signs in as a demo user (seed), visits pages signed-out and signed-in,
// and prints requests per page: server-side (Next) + browser combined,
// broken down by method+path. Also prints server response time (TTFB).
import pw from "@playwright/test";
const { chromium } = pw;
const [app, proxy, label = ""] = process.argv.slice(2);
const counts = async () => (await fetch(`${proxy}/__counts`)).json();
const reset = () => fetch(`${proxy}/__reset`, { method: "POST" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function visit(page, path, { settle = 1500 } = {}) {
  await reset();
  const t0 = Date.now();
  const resp = await page.goto(`${app}${path}`, { waitUntil: "load" });
  const ttfb = Date.now() - t0;
  await sleep(settle); // let client effects (realtime, trackers) fire
  const c = await counts();
  return { path, status: resp?.status(), ttfb, total: c.total, counts: c.counts };
}

const results = [];
const browser = await chromium.launch(process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {});
const noPrefetch = process.env.NO_PREFETCH === "1";
async function newPage(ctx) {
  const page = await ctx.newPage();
  if (noPrefetch) await page.route("**/*", (route) => {
    const h = route.request().headers();
    if (h["next-router-prefetch"]) return route.abort();
    return route.continue();
  });
  return page;
}
// signed out
{
  const ctx = await browser.newContext();
  const page = await newPage(ctx);
  for (const p of ["/", "/parties", "/login"]) results.push({ who: "visitor", ...(await visit(page, p)) });
  // a party page: find one id from the parties page
  const ids = await page.evaluate(() => [...document.querySelectorAll('a[href^="/events/"]')].map((a) => a.getAttribute("href")));
  const partyHref = ids.find((h) => /^\/events\/[0-9a-f-]{36}$/.test(h ?? ""));
  if (partyHref) results.push({ who: "visitor", ...(await visit(page, partyHref)) });
  await ctx.close();
}
// signed in as a demo user
{
  const ctx = await browser.newContext();
  const page = await newPage(ctx);
  await page.goto(`${app}/login`);
  await page.fill('input[type="email"]', "petey@demo.getspuds.com");
  await page.fill('input[type="password"]', "spudspass123");
  await reset();
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 }), page.click('button[type="submit"]')]);
  await sleep(1500);
  const c = await counts();
  results.push({ who: "login", path: "(sign in -> landing)", ttfb: 0, total: c.total, counts: c.counts });
  for (const p of ["/discover", "/profile", "/notifications", "/messages", "/clans", "/profile/hosting"])
    results.push({ who: "member", ...(await visit(page, p)) });
  const ids = await page.evaluate(() => [...document.querySelectorAll('a[href^="/events/"]')].map((a) => a.getAttribute("href")));
  await page.goto(`${app}/discover`);
  await sleep(1000);
  const ids2 = await page.evaluate(() => [...document.querySelectorAll('a[href^="/events/"]')].map((a) => a.getAttribute("href")));
  const partyHref = [...ids, ...ids2].find((h) => /^\/events\/[0-9a-f-]{36}$/.test(h ?? ""));
  if (partyHref) results.push({ who: "member", ...(await visit(page, partyHref)) });
  await ctx.close();
}
await browser.close();

console.log(`\n== Supabase requests per page load ${label} ==`);
console.log("who      total  ttfb(ms)  status  path");
for (const r of results) console.log(`${r.who.padEnd(8)} ${String(r.total).padStart(5)}  ${String(r.ttfb).padStart(8)}  ${String(r.status ?? "").padStart(6)}  ${r.path}`);
console.log("\n-- breakdown --");
for (const r of results) {
  console.log(`\n${r.who} ${r.path}:`);
  for (const [k, v] of Object.entries(r.counts)) console.log(`  ${String(v).padStart(3)}  ${k}`);
}
