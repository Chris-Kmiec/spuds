// Median server response time per path, signed in. Usage: node ttfb.mjs <appBase> <n> <path...>
import pw from "@playwright/test";
const { chromium } = pw;
const [app, nStr, ...paths] = process.argv.slice(2);
const n = Number(nStr);
const browser = await chromium.launch(process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {});
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.route("**/*", (route) => (route.request().headers()["next-router-prefetch"] ? route.abort() : route.continue()));
await page.goto(`${app}/login`);
await page.fill('input[type="email"]', "petey@demo.getspuds.com");
await page.fill('input[type="password"]', "spudspass123");
await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 }), page.click('button[type="submit"]')]);
const cookies = await ctx.cookies();
const cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
for (const p of paths) {
  const times = [];
  await fetch(`${app}${p}`, { headers: { cookie } }); // warm
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    const r = await fetch(`${app}${p}`, { headers: { cookie } });
    await r.arrayBuffer();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const med = times[Math.floor(n / 2)];
  const p90 = times[Math.floor(n * 0.9)];
  console.log(`${p.padEnd(44)} median ${med.toFixed(0).padStart(5)} ms   p90 ${p90.toFixed(0).padStart(5)} ms`);
}
await browser.close();
