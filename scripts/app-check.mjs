// HomesConnect phone-app layout check (Pixel 7, iPhone 13, a small 360 px
// Android, and a computer). Companion to scripts/install-check.mjs; same
// set-up (Playwright is not a project dependency):
//   node scripts/app-check.mjs https://<preview-url> docs/screenshots
import { chromium, webkit, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = (process.argv[2] || 'http://localhost:4173').replace(/\/$/, '');
const OUT = process.argv[3] || '.';
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok    ' : 'FAILED'} ${what}`); if (!ok) failed++; };
const shot = (page, name, full = false) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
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
const tab = (page, label) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: label, exact: true });
const settle = (page) => page.waitForLoadState('load').then(() => page.waitForTimeout(1200));

async function phone(engine, profile, tag) {
  console.log(`\n${tag}`);
  const browser = await engine.launch();
  const ctx = await browser.newContext(profile); await hideNetlifyToolbar(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  await page.goto(BASE + '/'); await settle(page);
  await page.getByRole('heading', { name: 'Newest homes' }).waitFor({ timeout: 15000 });
  check(await page.getByRole('navigation', { name: 'Main' }).isVisible(), 'bottom tab bar on Home');
  for (const t of ['Home', 'Homes', 'Calculate', 'Saved', 'Ask']) check(await tab(page, t).isVisible(), `tab: ${t}`);
  await page.locator('a[href^="/listing/"]').first().waitFor({ timeout: 15000 });
  const newest = await page.locator('section[aria-labelledby="newest-h"] a[href^="/listing/"]').count();
  check(newest > 0, `Home: newest homes from the live sheet (${newest})`);
  check(await page.getByRole('navigation', { name: 'Property types' }).getByRole('link').count() >= 3, 'Home: property-type tiles');
  check(await page.locator('h1').count() === 1, 'Home: one main heading (for Google)');
  check(await page.getByText('About HomesConnect').isVisible(), 'Home: About HomesConnect section');
  check(await fits(page), 'Home fits the screen');
  await shot(page, `${tag}-home`);

  // Area picker
  await page.getByRole('button', { name: /Area:/ }).click();
  const dlg = page.getByRole('dialog', { name: 'Choose an area' });
  check(await dlg.isVisible(), 'area picker opens');
  check(!(await page.getByRole('navigation', { name: 'Main' }).isVisible()), 'tab bar hidden behind the picker');
  await shot(page, `${tag}-area`);
  await page.keyboard.press('Escape');
  check(!(await dlg.isVisible().catch(() => false)), 'Escape closes the picker');

  // Homes list + filters
  await tab(page, 'Homes').click(); await settle(page);
  await page.getByText(/^\d+ homes?$/).waitFor({ timeout: 15000 });
  const total = Number((await page.getByText(/^\d+ homes?$/).textContent()).match(/\d+/)[0]);
  check(total > 0, `Homes: ${total} homes listed`);
  check(await fits(page), 'Homes fits the screen');
  await shot(page, `${tag}-homes`);
  await page.getByRole('button', { name: /^Filters/ }).click();
  const fd = page.getByRole('dialog', { name: 'Filters' });
  await fd.getByRole('button', { name: 'House', exact: true }).click();
  const showBtn = fd.getByRole('button', { name: /^Show \d+ homes?$/ });
  const n = Number((await showBtn.textContent()).match(/\d+/)[0]);
  check(n > 0 && n < total, `filter: House shows ${n} of ${total}`);
  await shot(page, `${tag}-filters`);
  await showBtn.click();
  await page.waitForTimeout(400);
  check(page.url().includes('ptype=House'), 'filter is kept in the address (shareable, Back works)');
  check(Number((await page.getByText(/^\d+ homes?$/).textContent()).match(/\d+/)[0]) === n, 'list shows the same count as the button');
  check(await page.getByRole('button', { name: /^House/ }).isVisible(), '"House ×" chip to remove the filter');

  // A home's page
  const first = page.locator('a[href^="/listing/"]').first();
  const href = await first.getAttribute('href');
  await first.click(); await settle(page);
  await page.locator('h1').waitFor({ timeout: 15000 });
  check(!(await page.getByRole('navigation', { name: 'Main' }).isVisible().catch(() => false)), 'home page: no tab bar (has its own Back)');
  const wa = page.getByRole('link', { name: /Enquire on WhatsApp/ });
  check(await wa.isVisible(), 'home page: pinned "Enquire on WhatsApp"');
  check((await wa.getAttribute('href')).includes('/.netlify/functions/go'), 'WhatsApp goes through the tracked link like the website');
  check(await page.getByText('BOND ESTIMATE').isVisible().catch(() => false), 'home page: bond estimate');
  check(await fits(page), 'home page fits the screen');
  await shot(page, `${tag}-home-page`);
  await shot(page, `${tag}-home-page-full`, true);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Back' }).first().click(); await settle(page);
  check(page.url().includes('/listings') && page.url().includes('ptype=House'), 'Back returns to the filtered list');

  // Saved
  await tab(page, 'Saved').click(); await settle(page);
  check(await page.locator(`a[href="${href}"]`).count() > 0, 'Saved: the saved home is there');
  await shot(page, `${tag}-saved`);
  await page.getByRole('button', { name: /from saved$/ }).first().click();
  check(await page.getByText('No saved homes yet').isVisible(), 'Saved: remove works');

  // Calculate
  await tab(page, 'Calculate').click(); await settle(page);
  check(await page.getByRole('button', { name: 'Back' }).isVisible(), 'Calculate: Back header');
  check(await tab(page, 'Calculate').getAttribute('aria-current') === 'page', 'Calculate tab is lit');
  check(await fits(page), 'Calculate fits the screen');
  await shot(page, `${tag}-calculate`);

  // Ask
  await tab(page, 'Ask').click(); await settle(page);
  check(await page.getByPlaceholder(/3 bed house in Mossel Bay/).isVisible(), 'Ask: the property assistant');
  check(await fits(page), 'Ask fits the screen');
  await shot(page, `${tag}-ask`);

  // A website page inside the app
  await page.goto(BASE + '/list-property'); await settle(page);
  check(await page.getByRole('button', { name: 'Back' }).isVisible() && await page.getByRole('navigation', { name: 'Main' }).isVisible(), 'other pages: Back header and tab bar');
  check(await fits(page), 'List a property fits the screen');
  await shot(page, `${tag}-list-property`);

  // A listing that no longer exists
  await page.goto(BASE + '/listing/NOPE-123'); await settle(page);
  check(await page.getByText('This home is no longer listed').waitFor({ timeout: 20000 }).then(() => true, () => false), 'removed listing: "no longer listed", not an old copy');

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''}`);
  await browser.close();
}

async function desktop() {
  console.log('\ncomputer');
  const browser = await chromium.launch();
  const dctx = await browser.newContext({ viewport: { width: 1366, height: 860 } }); await hideNetlifyToolbar(dctx);
  const page = await dctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  check(!(await page.getByRole('navigation', { name: 'Main' }).isVisible().catch(() => false)), 'computer: no tab bar, website as before');
  check(await page.locator('footer').isVisible(), 'computer: website footer');
  await page.goto(BASE + '/saved', { waitUntil: 'load' }); await page.waitForTimeout(800);
  check(new URL(page.url()).pathname === '/listings', 'computer: /saved goes to the listings page');
  await page.goto(BASE + '/ask', { waitUntil: 'load' }); await page.waitForTimeout(800);
  check(new URL(page.url()).pathname === '/search', 'computer: /ask goes to the AI search page');
  await browser.close();
}

await phone(chromium, devices['Pixel 7'], 'android');
await phone(webkit, devices['iPhone 13'], 'iphone');
await phone(chromium, { ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 } }, 'small-360');
await desktop();
console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed');
process.exitCode = failed ? 1 : 0;
