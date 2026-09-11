// /api/agents — the enumerable set of /agent/:slug pages.
//
// There is no agents table driving those routes: AgentPage.tsx resolves a slug
// by scanning live listings for toSlug(agentName). This endpoint derives the
// same set server-side so the sitemap can list agent pages and the edge SEO
// function can give each one a real title instead of the generic site card.
//
// Names only — no phone numbers, no email. Private sellers are excluded (see
// deriveAgents in _lib/publicListings.js).

import { loadPublicListings, deriveAgents } from './_lib/publicListings.js';

export const handler = async () => {
  let agents;
  try {
    agents = deriveAgents(await loadPublicListings());
  } catch (err) {
    console.error('[api/agents] load failed:', err.message);
    return {
      statusCode: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      body: JSON.stringify({ error: 'agents unavailable' }),
    };
  }

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
    body: JSON.stringify({ count: agents.length, data: agents }),
  };
};
