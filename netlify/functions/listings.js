// /api/listings — the machine-readable view of live HomesConnect stock.
//   GET /api/listings          -> every publicly visible listing (summary shape)
//   GET /api/listings?id=<ref> -> one listing (full public shape) or 404
//
// Consumers: netlify/edge-functions/seo-meta.ts (which runs on Deno and so
// cannot import the Node CSV loader directly — it fetches this over HTTP
// instead) and anything else that needs the live catalogue without scraping
// the page. The same live filter the browser applies is applied here, so a
// hidden, flagged or rejected row can never be reached through this endpoint.
//
// Never returns agent_phone, whatsapp, agent_email or the street address.

import { loadPublicListings, publicListing, publicSummary } from './_lib/publicListings.js';

function json(body, status = 200, cacheControl = 'public, max-age=300') {
  return {
    statusCode: status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
    },
    body: JSON.stringify(body),
  };
}

export const handler = async (event) => {
  const params = event.queryStringParameters || {};

  let listings;
  try {
    listings = await loadPublicListings();
  } catch (err) {
    console.error('[api/listings] load failed:', err.message);
    // Deliberately no seed/fallback catalogue: serving stale or invented stock
    // to a crawler is worse than serving nothing. The edge function treats a
    // non-200 as "use the generic head block" and leaves the page intact.
    return json({ error: 'listings unavailable' }, 503, 'no-store');
  }

  if (params.id) {
    // Case-insensitive on the Ref id, same as _lib/listings.js getListingByRef.
    const target = String(params.id).trim().toUpperCase();
    const found = listings.find((l) => l.id.toUpperCase() === target);
    if (!found) return json({ error: 'Listing not found', id: params.id }, 404, 'public, max-age=60');
    return json({ data: publicListing(found) });
  }

  return json({ count: listings.length, data: listings.map(publicSummary) });
};
