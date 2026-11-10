#!/usr/bin/env node
// Evidence capture: full-page PNG, PDF print, raw served HTML, metadata,
// SHA-256 hashes and a Wayback Machine submission for each URL.
// Usage: node scripts/capture-evidence.cjs <output-dir>
// Page content is saved as received; nothing is edited or summarised.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const URLS = [
  'https://www.citizen.co.za/lowvelder/news-headlines/2019/07/12/unfortunate-incident-leaves-man-coma-mbombela/',
  'https://lowvelder.co.za/493580/man-court-golf-club-fight-mbombela/',
  'https://www.citizen.co.za/lowvelder/news-headlines/2019/07/20/man-still-coma-alleged-fight-mbombela-golf-club/',
  'https://www.citizen.co.za/lowvelder/499285/golf-club-assault-victim-dies-johannesburg/',
  'https://www.citizen.co.za/lowvelder/news-headlines/local-news/2019/08/20/community-saddened-golf-club-victims-death/',
  'https://www.citizen.co.za/lowvelder/news-headlines/2019/11/05/police-possession-critical-autopsy-report/',
];

const outDir = path.resolve(process.argv[2] || 'Lowvelder-captures-2026-11-10');
fs.mkdirSync(outDir, { recursive: true });

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function timestamps(d) {
  const sast = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(d).replace(' ', 'T');
  return { utc: d.toISOString(), sast: `${sast}+02:00` };
}

function waybackSave(url) {
  // curl honours the environment's HTTPS proxy; follows the redirect to the snapshot.
  try {
    const out = execFileSync('curl', [
      '-sS', '-L', '--max-time', '240', '-o', '/dev/null', '-D', '-',
      '-w', '\n__FINAL__ %{http_code} %{url_effective}',
      `https://web.archive.org/save/${url}`,
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const m = out.match(/__FINAL__ (\d+) (\S+)/);
    const finalUrl = m ? m[2] : '';
    const loc = (out.match(/^content-location:\s*(\S+)/im) || [])[1];
    const candidate = /\/web\/\d{14}/.test(finalUrl) ? finalUrl
      : loc ? `https://web.archive.org${loc}` : '';
    if (candidate) return { link: candidate, error: '' };
    return { link: '', error: `Wayback returned HTTP ${m ? m[1] : '?'} without a snapshot link` };
  } catch (e) {
    return { link: '', error: `Wayback submission failed: ${(e.stderr || e.message || '').toString().trim()}` };
  }
}

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

(async () => {
  const browser = await chromium.launch();
  const rows = [];

  for (let i = 0; i < URLS.length; i++) {
    const n = String(i + 1).padStart(2, '0');
    const url = URLS[i];
    const row = {
      no: n, url, final_url: '', title: '', published_time: '', modified_time: '', http_status: '',
      capture_time_utc: '', capture_time_johannesburg: '',
      screenshot_file: '', screenshot_sha256: '', pdf_file: '', pdf_sha256: '',
      html_file: '', html_sha256: '', wayback_link: '', error: '',
    };
    const t = timestamps(new Date());
    row.capture_time_utc = t.utc;
    row.capture_time_johannesburg = t.sast;
    console.log(`[${n}] ${url}`);

    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await context.newPage();
    try {
      const resp = await page.goto(url, { waitUntil: 'load', timeout: 90000 });
      if (!resp) throw new Error('No response received');
      row.http_status = resp.status();
      row.final_url = page.url();
      try { await page.waitForLoadState('networkidle', { timeout: 20000 }); } catch {}

      const html = `${n}.html`;
      fs.writeFileSync(path.join(outDir, html), await resp.body());
      row.html_file = html;

      row.title = await page.title();
      const meta = (p) => page.$eval(`meta[property="${p}"]`, (el) => el.getAttribute('content')).catch(() => '');
      row.published_time = await meta('article:published_time');
      row.modified_time = await meta('article:modified_time');

      const png = `${n}.png`;
      await page.screenshot({ path: path.join(outDir, png), fullPage: true });
      row.screenshot_file = png;

      const pdf = `${n}.pdf`;
      await page.pdf({ path: path.join(outDir, pdf), format: 'A4', printBackground: true });
      row.pdf_file = pdf;
    } catch (e) {
      row.error = `Page load/capture failed: ${e.message.split('\n')[0]}`;
      console.log(`   ${row.error}`);
    } finally {
      await context.close();
    }

    for (const k of ['screenshot', 'pdf', 'html']) {
      if (row[`${k}_file`]) row[`${k}_sha256`] = sha256(path.join(outDir, row[`${k}_file`]));
    }

    const wb = waybackSave(url);
    row.wayback_link = wb.link;
    if (wb.error) row.error = [row.error, wb.error].filter(Boolean).join(' | ');
    console.log(`   wayback: ${wb.link || wb.error}`);
    rows.push(row);
  }
  await browser.close();

  const cols = Object.keys(rows[0]);
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n';
  fs.writeFileSync(path.join(outDir, 'capture-log.csv'), csv);
  console.log(`Wrote ${path.join(outDir, 'capture-log.csv')}`);
})();
