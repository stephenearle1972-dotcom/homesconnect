/* HomesConnect app service worker (app v1, 23 December 2026).
 *
 * Copied from CarsConnect's public/sw.js (itself from the vaalwaterconnect
 * town web app). It exists so phones can install HomesConnect from the
 * browser; it must never show an old listing.
 *
 * Registered only on phones and in the installed app (src/lib/pwa.ts).
 * Computers never register it. Rules:
 *  - Pages: always from the network. The saved copy is used ONLY to show the
 *    "You're offline" page when there is no connection.
 *  - /assets/*: Vite gives every build new file names, so a saved copy can
 *    never be out of date. These are the only files kept.
 *  - Everything else — /api/* (listings, agents), /.netlify/*, the Google
 *    Sheets listing data, photos, Google — is not touched at all, so
 *    listings and prices always come live from the network.
 *  - A new version takes over at once (skipWaiting + clients.claim); the page
 *    reloads itself once when that happens.
 *
 * KILL SWITCH: replace this file's contents with scripts/sw-kill.js and
 * deploy. Every phone drops the service worker the next time it opens the
 * site. See docs/app.md.
 */
const VERSION = 'hc-app-v1';
const CACHE = VERSION + '-assets';
const OFFLINE_URL = '/offline.html';
const MAX_ASSETS = 60;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.add(new Request(OFFLINE_URL, { cache: 'reload' })))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ASSETS; i++) {
    if (!keys[i].url.endsWith(OFFLINE_URL)) await cache.delete(keys[i]);
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // Google Sheets, photos, fonts: untouched
  if (url.pathname.startsWith('/api/')) return;      // listings and agents: ALWAYS live
  if (url.pathname.startsWith('/.netlify/')) return; // functions: never cached here

  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') { cache.put(req, res.clone()).then(() => trim(cache)); }
        return res;
      })
    );
  }
  // Anything else: no respondWith, so the browser handles it normally.
});
