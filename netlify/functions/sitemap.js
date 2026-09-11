// /sitemap.xml — built fresh on every request.
//
// Replaces the build-time generator (scripts/generate-sitemap.mjs), which only
// ever refreshed when someone deployed and which shipped 15 static URLs and
// zero listings to production. Reading at request time means the sitemap can
// never drift from live stock, and it uses the same loadPublicListings() filter
// as /api/listings and the edge SEO function, so the three can't disagree.

import { loadPublicListings, deriveAgents } from './_lib/publicListings.js';

const SITE = 'https://homesconnect.co.za';

// Stable, public, indexable routes. Transactional/private routes (/seller,
// /make-offer, /offer-consent, /listing-success) stay out on purpose — same
// set the old build-time generator used.
const STATIC_ROUTES = [
  { loc: '/', changefreq: 'daily', priority: '1.0' },
  { loc: '/listings', changefreq: 'daily', priority: '0.9' },
  { loc: '/search', changefreq: 'weekly', priority: '0.7' },
  { loc: '/conveyancers', changefreq: 'weekly', priority: '0.6' },
  { loc: '/list-property', changefreq: 'monthly', priority: '0.7' },
  { loc: '/list-conveyancer', changefreq: 'monthly', priority: '0.4' },
  { loc: '/calculators', changefreq: 'monthly', priority: '0.6' },
  { loc: '/calculators/bond-repayment', changefreq: 'monthly', priority: '0.6' },
  { loc: '/calculators/affordability', changefreq: 'monthly', priority: '0.6' },
  { loc: '/calculators/cost-of-buying', changefreq: 'monthly', priority: '0.6' },
  { loc: '/faq', changefreq: 'yearly', priority: '0.2' },
  { loc: '/terms', changefreq: 'yearly', priority: '0.2' },
  { loc: '/privacy', changefreq: 'yearly', priority: '0.2' },
  { loc: '/disclaimer', changefreq: 'yearly', priority: '0.2' },
  { loc: '/cookies', changefreq: 'yearly', priority: '0.2' },
];

function xmlEscape(s) {
  return String(s).replace(/[<>&'"]/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
}

// Only emit <lastmod> for a date we can actually vouch for — a malformed
// date_listed cell becomes no lastmod at all rather than an invalid one,
// which would fail sitemap validation for the whole file.
function lastmodOf(dateListed) {
  const d = String(dateListed || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null;
}

function urlEntry({ loc, lastmod, changefreq, priority }) {
  return [
    '  <url>',
    `    <loc>${xmlEscape(SITE + loc)}</loc>`,
    lastmod ? `    <lastmod>${lastmod}</lastmod>` : null,
    changefreq ? `    <changefreq>${changefreq}</changefreq>` : null,
    priority ? `    <priority>${priority}</priority>` : null,
    '  </url>',
  ].filter(Boolean).join('\n');
}

function xmlResponse(entries) {
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
    body:
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      entries.join('\n') +
      '\n</urlset>\n',
  };
}

export const handler = async () => {
  const staticEntries = STATIC_ROUTES.map(urlEntry);

  try {
    const listings = await loadPublicListings();
    const listingEntries = listings.map((l) =>
      urlEntry({
        loc: `/listing/${encodeURIComponent(l.id)}`,
        lastmod: lastmodOf(l.dateListed),
        changefreq: 'weekly',
        priority: '0.8',
      }));
    const agentEntries = deriveAgents(listings).map((a) =>
      urlEntry({ loc: `/agent/${encodeURIComponent(a.slug)}`, changefreq: 'weekly', priority: '0.5' }));

    return xmlResponse([...staticEntries, ...listingEntries, ...agentEntries]);
  } catch (err) {
    // A broken CSV fetch shouldn't hand crawlers a 500 — that reads as "the
    // site is down". Serve the static routes and let the next crawl pick up
    // the listings.
    console.warn('[sitemap] listings fetch failed, serving static routes only:', err.message);
    return xmlResponse(staticEntries);
  }
};
