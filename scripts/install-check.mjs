// HomesConnect app check with real phone emulation: Playwright's Pixel 7
// (Chrome/Android) and iPhone 13 (Safari/WebKit) profiles, plus a computer.
// Same idea as CarsConnect's scripts/install-check.mjs.
//
// Playwright is not a project dependency. To run (any folder):
//   npm install playwright && npx playwright install chromium webkit
//   node scripts/install-check.mjs https://<preview-url> docs/screenshots
// Exits with an error if any check fails.
//
// Android note: Chrome only offers to install ("beforeinstallprompt") on a
// real phone. Headless Chrome usually does not, so when no real offer comes
// within 2 seconds this script hands the page a stand-in offer and checks
// that our Install button opens it. It says which one it used.

import { chromium, webkit, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = (process.argv[2] || 'http://localhost:4173').replace(/\/$/, '');
const OUT = process.argv[3] || '.';
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok    ' : 'FAILED'} ${what}`); if (!ok) failed++; };
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
// Netlify's review toolbar exists only on preview links (never the real site)
// and sits over the tab bar, so the checks hide it.
const hideNetlifyToolbar = async (ctx) => {
  await ctx.route(/app\.netlify\.com|netlify-cdp|\/\.netlify\/(?:cdp|drawer)/, r => r.abort());
  await ctx.addInitScript(() => {
    const css = '[data-netlify-deploy-id],iframe[title="Netlify Drawer"]{display:none!important}';
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); });
  });
};
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

const STAND_IN_OFFER = () => {
  window.__standInPrompted = false;
  const e = new Event('beforeinstallprompt');
  e.prompt = async () => { window.__standInPrompted = true; };
  e.userChoice = Promise.resolve({ outcome: 'dismissed' });
  window.dispatchEvent(e);
};

async function android() {
  console.log('\n== Pixel 7 (Chrome, Android)');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }); await hideNetlifyToolbar(ctx);
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  check(await page.locator('link[rel="manifest"]').count() === 1, 'phone home page links the app manifest');
  const m = await (await page.request.get(BASE + '/manifest.webmanifest')).json();
  check(m.name === 'HomesConnect' && m.display === 'standalone' && m.start_url === '/', 'manifest: name HomesConnect, opens full screen at Home');
  for (const icon of m.icons) {
    const r = await page.request.get(BASE + icon.src);
    check(r.ok() && r.headers()['content-type']?.includes('png'), `icon ${icon.src} (${icon.purpose})`);
  }
  const sw = await page.evaluate(async () => {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 8000))]);
    return reg ? reg.active?.scriptURL : null;
  });
  check(!!sw && sw.endsWith('/sw.js'), 'service worker running (what makes it installable)');
  check(await page.getByTestId('get-app-button').isVisible(), '"Get app" button in the header');
  check(await fits(page), 'header fits the screen (no sideways scroll)');

  const real = await page.evaluate(() => new Promise(r => {
    if (window.__hcInstallPrompt) return r(true);
    window.addEventListener('beforeinstallprompt', () => r(true), { once: true });
    setTimeout(() => r(false), 2000);
  }));
  if (!real) await page.evaluate(STAND_IN_OFFER);
  console.log(`       (${real ? "Chrome's real install offer" : 'stand-in install offer: headless Chrome made none'})`);
  await page.getByTestId('install-banner').waitFor({ timeout: 6000 }).catch(() => {});
  check(await page.getByTestId('install-banner').isVisible(), 'install banner on Home after 3 seconds');
  check(await page.getByTestId('install-banner').getByText('Install', { exact: true }).isVisible(), 'banner has an Install button');
  await shot(page, 'install-banner-pixel7');
  await page.getByTestId('install-banner').getByText('Install', { exact: true }).click();
  if (!real) check(await page.evaluate(() => window.__standInPrompted), 'Install opens the install dialog');

  // Not now hides it for 7 days
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  await page.evaluate(STAND_IN_OFFER);
  await page.getByTestId('install-banner').waitFor({ timeout: 6000 });
  await page.getByTestId('install-banner').getByText('Not now').click();
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(STAND_IN_OFFER);
  await page.waitForTimeout(3600);
  check(!(await page.getByTestId('install-banner').isVisible()), '"Not now" hides the banner');

  // /app without an offer: the menu steps
  await page.goto(BASE + '/app', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  await page.waitForTimeout(3300);
  check(await page.getByText('Add it in 2 steps').isVisible(), '/app on Android: install steps');
  check(await fits(page), '/app fits the screen');
  await shot(page, 'app-page-pixel7');

  // Listings must never come from a saved copy: browse, then look in the cache.
  await page.goto(BASE + '/listings', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  await page.waitForTimeout(1000);
  const cached = await page.evaluate(async () => {
    const out = [];
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname);
    return out;
  });
  check(cached.length > 0 && cached.every(p => p.startsWith('/assets/') || p === '/offline.html'), `saved on the phone: only program files and the offline page (${cached.length} files)`);

  // Offline
  await ctx.setOffline(true);
  await page.goto(BASE + '/listings').catch(() => {});
  check(await page.getByText("You're offline").isVisible().catch(() => false), 'no connection: "You\'re offline" page, not old listings');
  await shot(page, 'offline-pixel7');
  await ctx.setOffline(false);
  await browser.close();
}

async function iphone() {
  console.log('\n== iPhone 13 (Safari)');
  const browser = await webkit.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'] }); await hideNetlifyToolbar(ctx);
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  check(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href') === '/app/apple-touch-icon.png', 'iPhone home-screen icon set');
  check((await page.request.get(BASE + '/app/apple-touch-icon.png')).ok(), 'iPhone icon file loads');
  check(await page.getByTestId('get-app-button').isVisible(), '"Get app" button in the header');
  check(await fits(page), 'header fits the screen (no sideways scroll)');
  await page.getByTestId('install-banner').waitFor({ timeout: 6000 }).catch(() => {});
  check(await page.getByTestId('install-banner').getByText('Add to Home Screen').isVisible().catch(() => false), 'banner: "Tap Share, then Add to Home Screen"');
  await shot(page, 'install-banner-iphone13');
  await page.getByTestId('install-banner').getByText('Show me how').click();
  await page.waitForURL('**/app');
  check(await page.getByText('Add it in 3 steps').isVisible(), '"Show me how" opens /app with the 3 iPhone steps');
  check(await fits(page), '/app fits the screen');
  await shot(page, 'app-page-iphone13');
  await browser.close();

  // Opened from the Home Screen icon
  const b2 = await webkit.launch();
  const c2 = await b2.newContext({ ...devices['iPhone 13'] }); await hideNetlifyToolbar(c2);
  await c2.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  const p2 = await c2.newPage();
  await p2.goto(BASE + '/', { waitUntil: 'load' }); await p2.waitForTimeout(1500);
  await p2.waitForTimeout(3600);
  check(!(await p2.getByTestId('get-app-button').isVisible()) && !(await p2.getByTestId('install-banner').isVisible()), 'in the installed app: no "Get app" button, no banner');
  await shot(p2, 'installed-iphone13');
  await b2.close();
}

async function desktop() {
  console.log('\n== Computer (Chrome)');
  const browser = await chromium.launch();
  const dctx = await browser.newContext({ viewport: { width: 1366, height: 860 } }); await hideNetlifyToolbar(dctx);
  const page = await dctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(3600);
  check(await page.locator('link[rel="manifest"]').count() === 0, 'computer: website unchanged (no manifest on Home)');
  check(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length === 0), 'computer: no service worker');
  check(!(await page.getByTestId('install-banner').isVisible()), 'computer: no install banner');
  await page.goto(BASE + '/app', { waitUntil: 'load' });
  await page.getByTestId('app-qr').waitFor();
  check(await page.getByTestId('app-qr').evaluate(img => img.complete && img.naturalWidth > 0), '/app on a computer: QR code to scan');
  await shot(page, 'app-page-desktop');
  await browser.close();
}

await android();
await iphone();
await desktop();
console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed');
process.exitCode = failed ? 1 : 0;
