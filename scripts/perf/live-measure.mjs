// Requests to Supabase while a going guest sits on a live party page.
// Usage: node live-measure.mjs <appBase> <proxyBase> <eventId> <seconds>
import pw from "@playwright/test";
const { chromium } = pw;
const [app, proxy, eventId, secs = "65"] = process.argv.slice(2);
const counts = async () => (await fetch(`${proxy}/__counts`)).json();
const browser = await chromium.launch(process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {});
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto(`${app}/login`);
await page.fill('input[type="email"]', "petey@demo.getspuds.com");
await page.fill('input[type="password"]', "spudspass123");
await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 }), page.click('button[type="submit"]')]);
await page.goto(`${app}/events/${eventId}`, { waitUntil: "load" });
const live = await page.getByText(/Who's here/).count();
console.log(`live section present: ${live > 0}`);
await new Promise((r) => setTimeout(r, 3000));
await fetch(`${proxy}/__reset`, { method: "POST" });
await new Promise((r) => setTimeout(r, Number(secs) * 1000));
const c = await counts();
console.log(`requests in ${secs}s on the live party page: ${c.total}`);
for (const [k, v] of Object.entries(c.counts)) console.log(`  ${String(v).padStart(3)}  ${k}`);
await browser.close();
