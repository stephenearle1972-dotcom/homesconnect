/* KILL SWITCH for the HomesConnect app service worker.
 *
 * NOT served while it lives in scripts/. To use it:
 *   1. Copy this file over public/sw.js (keep the name sw.js).
 *   2. Deploy homesconnect to production (one deploy).
 * Each phone checks /sw.js whenever the site is opened, picks this up, deletes
 * every saved file, removes the service worker and reloads the page from the
 * network. The site then works as a plain website on that phone.
 *
 * Rolling back to an older deploy alone does NOT remove a service worker that
 * phones already have — this file does. See docs/app.md.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const c of clients) c.navigate(c.url);
  })());
});
