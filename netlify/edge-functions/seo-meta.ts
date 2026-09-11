// Netlify Edge Function — server-side (edge-side) SEO rendering.
//
// Why this exists: HomesConnect is a Vite/React SPA. Its <Seo> component
// (src/lib/seo.tsx) only runs after the JS bundle executes, so `curl
// https://homesconnect.co.za/listing/HC-GRF-021` returned a ~4 KB shell with
// the homepage's title and no listing content at all. ChatGPT web search,
// Bing, WhatsApp/Facebook link scrapers and every other non-JS-executing
// reader therefore saw a site with zero properties on it.
//
// This function rewrites the raw HTML response before it reaches the client:
//   * the <head> block between the SEO-FALLBACK markers in index.html is
//     replaced with route-specific title/description/canonical/OG/Twitter and,
//     for a listing, the same RealEstateListing JSON-LD src/lib/seo.tsx builds;
//   * for /listing/:id, / and /listings a plain-HTML block is injected into
//     the body so there is real, readable, linkable content for a crawler that
//     never runs JS.
//
// The client-side React layer is untouched and still owns in-app navigation.
// index.html's inline pre-React script removes both the head fallback and the
// injected body blocks before React mounts, so the two layers never coexist in
// the hydrated DOM and a human never sees duplicated content.
//
// Registered via netlify.toml's [[edge_functions]] (path "/*" plus an
// excludedPath list) rather than an in-file `export const config`, so the path
// isn't declared in two places.
//
// Runs on Deno, not Node — it deliberately does NOT import the Node CSV loader
// in netlify/functions/_lib/. It calls this same deploy's /api/listings and
// /api/agents over HTTP and caches the result in module scope for
// CACHE_TTL_MS, so a warm isolate isn't refetching on every request.

const SITE_URL = "https://homesconnect.co.za";
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;
const CACHE_TTL_MS = 5 * 60 * 1000;

const FALLBACK_START = "<!-- SEO-FALLBACK-START";
const FALLBACK_END = "<!-- SEO-FALLBACK-END -->";
const ROOT_DIV = '<div id="root"></div>';

interface RouteMeta {
  title: string;
  description: string;
  path: string;
}

interface ListingSummary {
  id: string;
  title: string;
  price: number;
  priceDisplay: string;
  type: string;
  propertyType: string;
  bedrooms: number;
  bathrooms: number;
  suburb: string;
  city: string;
  province: string;
  imageUrl: string;
  dateListed: string;
  agentAgency: string;
  description: string;
}

interface Listing extends ListingSummary {
  tier: string;
  garage: number;
  garden: boolean;
  pool: boolean;
  petFriendly: boolean;
  image2: string;
  image3: string;
  agentName: string;
  agentSlug: string;
  sellerType: string;
  featured: boolean;
  sizeSqm: number;
}

interface AgentRow {
  slug: string;
  name: string;
  agency: string;
  listingCount: number;
}

// Copied verbatim from each page's own <Seo> call — HomePage.tsx,
// ListingsPage.tsx, SearchPage.tsx, ListPropertyPage.tsx,
// ConveyancersPage.tsx and calculators/CalculatorsPage.tsx's SEO_BY_TAB.
// Nothing here is invented; if a page's copy changes, change it here too.
// Routes with no <Seo> of their own (/faq, /terms, /privacy, /disclaimer,
// /cookies, /listing-success and the transactional routes) are absent on
// purpose and fall through to index.html's untouched site-wide block.
const STATIC_ROUTES: Record<string, RouteMeta> = {
  "/": {
    title: "HomesConnect — Buy, Rent and Sell Property on WhatsApp | South Africa",
    description:
      "South Africa's WhatsApp-powered property search. Browse homes to buy or rent, list your own property, and connect with sellers directly on WhatsApp.",
    path: "/",
  },
  "/listings": {
    title: "Property Listings — Houses & Apartments for Sale and Rent | HomesConnect",
    description:
      "Browse HomesConnect property listings across South Africa. Filter homes for sale or to rent by province, city, price and bedrooms — then enquire on WhatsApp.",
    path: "/listings",
  },
  "/search": {
    title: "AI Property Search — Find Homes in Real Time | HomesConnect",
    description:
      "Search South African property listings with the HomesConnect AI assistant. Describe what you want — area, price, bedrooms, features — and get instant matches.",
    path: "/search",
  },
  "/list-property": {
    title: "List Your Property — Sell or Rent on WhatsApp | HomesConnect",
    description:
      "List your property on HomesConnect from R99/month — no commission. Live on the website and WhatsApp bot within 48 hours. Agents and private sellers welcome.",
    path: "/list-property",
  },
  "/conveyancers": {
    title: "Conveyancers Directory — Find a Property Attorney | HomesConnect",
    description:
      "A free directory of South African conveyancers and property attorneys. Search by province and region to find a firm to handle your property transfer.",
    path: "/conveyancers",
  },
  // CalculatorsPage defaults to the bond-repayment tab on /calculators, so
  // both paths carry that tab's copy — exactly as the client does.
  "/calculators": {
    title: "Bond Repayment Calculator — Estimate Your Monthly Instalment | HomesConnect",
    description:
      "Work out your estimated monthly bond instalment. Enter the purchase price, deposit, interest rate and term for an instant South African bond repayment estimate.",
    path: "/calculators",
  },
  "/calculators/bond-repayment": {
    title: "Bond Repayment Calculator — Estimate Your Monthly Instalment | HomesConnect",
    description:
      "Work out your estimated monthly bond instalment. Enter the purchase price, deposit, interest rate and term for an instant South African bond repayment estimate.",
    path: "/calculators/bond-repayment",
  },
  "/calculators/affordability": {
    title: "Bond Affordability Calculator — What Can I Afford? | HomesConnect",
    description:
      "Estimate the maximum home loan and purchase price you could afford in South Africa, based on your income, monthly expenses and existing debt.",
    path: "/calculators/affordability",
  },
  "/calculators/cost-of-buying": {
    title: "Cost of Buying a House Calculator — Transfer Duty & Fees | HomesConnect",
    description:
      "Estimate the full upfront cash needed to buy a property in South Africa: SARS transfer duty, attorney fees, bond registration and Deeds Office fees.",
    path: "/calculators/cost-of-buying",
  },
};

// Mirrors CalculatorsPage.tsx's jsonLd useMemo (WebApplication + FAQPage).
// PRIME_RATE / RATES_LAST_VERIFIED come from src/config/propertyRates.ts —
// if those change, these strings must change with them.
const PRIME_RATE = "10.5";
const RATES_LAST_VERIFIED = "2026-07-27";

const CALCULATOR_FAQ: Record<string, { q: string; a: string }[]> = {
  "bond-repayment": [
    {
      q: "What is the current prime lending rate?",
      a: `The prime lending rate used in this calculator is ${PRIME_RATE}%, as at ${RATES_LAST_VERIFIED}. Banks typically price home loans at prime, or at a discount or premium to prime depending on your credit profile.`,
    },
    {
      q: "Does this calculator include bank fees?",
      a: "It shows the typical bank monthly admin fee as its own line, separately from your instalment — it is never folded silently into the number you see.",
    },
  ],
  affordability: [
    {
      q: "How do banks decide what I can afford?",
      a: "Banks generally apply two tests: your instalment as a share of gross income (roughly 30%), and your actual monthly surplus after expenses and debt. Whichever gives the lower amount usually sets your limit.",
    },
    {
      q: "Can I add transfer costs to my bond?",
      a: "No — transfer duty, attorney fees and Deeds Office fees are paid in cash and cannot normally be added to your bond. They come out of your deposit or other available cash.",
    },
  ],
  "cost-of-buying": [
    {
      q: "How much transfer duty do I pay on a R2 million house?",
      a: "On a R2 000 000 purchase, SARS transfer duty is R33 786. No transfer duty is payable on the portion of the price at or below R1 210 000.",
    },
    {
      q: "What is the current prime lending rate?",
      a: `The prime lending rate used across these calculators is ${PRIME_RATE}%, as at ${RATES_LAST_VERIFIED}.`,
    },
    {
      q: "Can I add transfer costs to my bond?",
      a: "No — transfer costs are paid in cash, separately from your bond, and are due before or at registration.",
    },
  ],
};

function calculatorJsonLd(tab: string): Record<string, unknown>[] {
  const faq = CALCULATOR_FAQ[tab];
  if (!faq) return [];
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "HomesConnect Property Calculators",
      applicationCategory: "FinanceApplication",
      operatingSystem: "Any (web browser)",
      url: `${SITE_URL}/calculators`,
      offers: { "@type": "Offer", price: "0", priceCurrency: "ZAR" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];
}

// ---------------------------------------------------------------------------
// Data access. Every fetch goes to this deploy's own origin (not the hardcoded
// SITE_URL) so a draft/preview deploy reads its own functions and its own
// context's sheet tab — which is what makes this testable before it goes live.
// Canonical URLs still always point at SITE_URL.
// ---------------------------------------------------------------------------

const listingCache = new Map<string, { data: Listing | null; fetchedAt: number }>();
let allCache: { data: ListingSummary[]; fetchedAt: number } | null = null;
let agentCache: { data: AgentRow[]; fetchedAt: number } | null = null;

function fresh(fetchedAt: number): boolean {
  return Date.now() - fetchedAt < CACHE_TTL_MS;
}

async function fetchListing(origin: string, id: string): Promise<Listing | null> {
  const cached = listingCache.get(id);
  if (cached && fresh(cached.fetchedAt)) return cached.data;

  try {
    const res = await fetch(`${origin}/api/listings?id=${encodeURIComponent(id)}`);
    if (res.status === 404) {
      // A genuine "no such live listing" — safe to remember, and worth
      // remembering so a crawler walking dead ids doesn't re-hit the sheet.
      listingCache.set(id, { data: null, fetchedAt: Date.now() });
      return null;
    }
    if (!res.ok) return null; // 5xx: don't cache, retry on the next request
    const json = await res.json();
    const data = (json && json.data ? json.data : null) as Listing | null;
    listingCache.set(id, { data, fetchedAt: Date.now() });
    return data;
  } catch (err) {
    console.error("seo-meta: listing fetch failed for", id, err);
    return null; // never cache a network failure
  }
}

async function fetchAllListings(origin: string): Promise<ListingSummary[]> {
  if (allCache && fresh(allCache.fetchedAt)) return allCache.data;
  try {
    const res = await fetch(`${origin}/api/listings`);
    if (!res.ok) return allCache ? allCache.data : [];
    const json = await res.json();
    const data = (json && Array.isArray(json.data) ? json.data : []) as ListingSummary[];
    allCache = { data, fetchedAt: Date.now() };
    return data;
  } catch (err) {
    console.error("seo-meta: listings fetch failed", err);
    return allCache ? allCache.data : [];
  }
}

async function fetchAgent(origin: string, slug: string): Promise<AgentRow | null> {
  if (!agentCache || !fresh(agentCache.fetchedAt)) {
    try {
      const res = await fetch(`${origin}/api/agents`);
      if (res.ok) {
        const json = await res.json();
        if (json && Array.isArray(json.data)) {
          agentCache = { data: json.data as AgentRow[], fetchedAt: Date.now() };
        }
      }
    } catch (err) {
      console.error("seo-meta: agents fetch failed", err);
    }
  }
  if (!agentCache) return null;
  return agentCache.data.find((a) => a.slug === slug) || null;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function esc(s: unknown): string {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c],
  );
}

function localityOf(l: { suburb?: string; city?: string }): string {
  return l.suburb || l.city || "";
}

// Field-for-field port of listingJsonLd() in src/lib/seo.tsx. JSON.stringify
// drops `undefined` values, which is exactly what the client relies on too, so
// the emitted JSON matches what React injects on the same page.
function buildListingJsonLd(l: Listing): Record<string, unknown> {
  const canonical = `${SITE_URL}/listing/${l.id}`;
  const images = [l.imageUrl, l.image2, l.image3].filter(Boolean);
  const locality = localityOf(l);
  const isApartment = /apartment|flat|unit/i.test(l.propertyType || "");

  const accommodation: Record<string, unknown> = {
    "@type": isApartment ? "Apartment" : "House",
    name: l.title,
    numberOfBedrooms: l.bedrooms || undefined,
    numberOfBathroomsTotal: l.bathrooms || undefined,
    numberOfRooms: l.bedrooms || undefined,
    petsAllowed: l.petFriendly || undefined,
    address: {
      "@type": "PostalAddress",
      addressLocality: locality || undefined,
      addressRegion: l.province || undefined,
      addressCountry: "ZA",
    },
  };
  if (l.sizeSqm) {
    accommodation.floorSize = { "@type": "QuantitativeValue", value: l.sizeSqm, unitCode: "MTK" };
  }

  return {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: l.title,
    url: canonical,
    description: (l.description || `${l.title} in ${locality}, ${l.province}.`).slice(0, 300),
    image: images.length ? images : undefined,
    datePosted: l.dateListed || undefined,
    ...(l.price
      ? {
          offers: {
            "@type": "Offer",
            price: l.price,
            priceCurrency: "ZAR",
            availability: "https://schema.org/InStock",
            url: canonical,
            ...(l.type === "rent"
              ? { businessFunction: "http://purl.org/goodrelations/v1#LeaseOut" }
              : { businessFunction: "http://purl.org/goodrelations/v1#Sell" }),
          },
        }
      : {}),
    about: accommodation,
  };
}

function buildHeadBlock(
  meta: RouteMeta,
  opts: { image?: string; type?: string; jsonLd?: Record<string, unknown>[] },
): string {
  const url = meta.path === "/" ? `${SITE_URL}/` : `${SITE_URL}${meta.path}`;
  const isDefaultImage = !opts.image;
  const image = opts.image || DEFAULT_OG_IMAGE;
  const type = opts.type || "website";
  const title = esc(meta.title);
  const description = esc(meta.description);

  const lines = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="robots" content="index,follow" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:site_name" content="HomesConnect" />`,
    `<meta property="og:type" content="${esc(type)}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
  ];
  // Only claim dimensions for the share image we actually control.
  if (isDefaultImage) {
    lines.push(`<meta property="og:image:width" content="1200" />`);
    lines.push(`<meta property="og:image:height" content="630" />`);
  }
  lines.push(
    `<meta property="og:locale" content="en_ZA" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
  );
  for (const ld of opts.jsonLd || []) {
    // data-ssr marks this as the edge's copy. index.html's pre-React script
    // removes exactly these before React mounts, because <Seo /> appends its
    // own #route-jsonld for the same route and two identical RealEstateListing
    // blocks in one document helps nobody. Every other tag above is left in
    // place: <Seo /> upserts meta tags by selector, so it overwrites them
    // rather than duplicating them, and routes that render no <Seo /> at all
    // (/agent/:slug, /faq, /terms, /privacy, ...) keep the server-sent tags
    // instead of hydrating into an empty <head>.
    // A literal "</" inside a JSON string would close the script tag early.
    lines.push(
      `<script type="application/ld+json" data-ssr="1">${JSON.stringify(ld).replace(/<\//g, "<\\/")}</script>`,
    );
  }
  return lines.join("\n    ");
}

// The crawler-readable body. Mirrors what ListingDetailPage.tsx renders — same
// heading, same price, same specs, same photos, same description, same two
// destinations (the listing page and the tracked WhatsApp redirect). Nothing
// here is shown to a crawler that isn't also shown to a person.
function buildListingBody(l: Listing): string {
  const images = [l.imageUrl, l.image2, l.image3].filter(Boolean);
  const deal = l.type === "rent" ? "To let" : "For sale";
  const locality = [l.suburb, l.city, l.province].filter(Boolean).join(", ");
  const specs = [
    `${l.bedrooms} bedrooms`,
    `${l.bathrooms} bathrooms`,
    l.garage ? `${l.garage} garages` : "",
    l.propertyType,
  ]
    .filter(Boolean)
    .join(" · ");

  const parts = [
    `<div id="ssr-listing">`,
    `<h1>${esc(l.title)}</h1>`,
    `<p>${esc(deal)} · ${esc(l.priceDisplay)}</p>`,
    `<p>${esc(specs)}</p>`,
    `<p>${esc(locality)}</p>`,
  ];
  for (const src of images) {
    parts.push(`<img src="${esc(src)}" alt="${esc(l.title)}" width="800" />`);
  }
  parts.push(`<h2>About this property</h2>`);
  parts.push(`<p>${esc(l.description)}</p>`);
  if (l.sizeSqm) parts.push(`<p>Size: ${esc(l.sizeSqm)} m²</p>`);
  if (l.agentAgency) parts.push(`<p>Marketed by ${esc(l.agentAgency)}</p>`);
  parts.push(`<p>Listing ID: ${esc(l.id)}</p>`);
  parts.push(`<p><a href="${esc(`${SITE_URL}/listing/${l.id}`)}">View ${esc(l.title)} on HomesConnect</a></p>`);
  parts.push(
    `<p><a href="${esc(
      `/.netlify/functions/go?ref=${encodeURIComponent(l.id)}&src=web&to=hc`,
    )}" rel="nofollow">Enquire about this property on WhatsApp</a></p>`,
  );
  parts.push(`<p><a href="${esc(`${SITE_URL}/listings`)}">Browse all HomesConnect listings</a></p>`);
  parts.push(`</div>`);
  return parts.join("\n      ");
}

// The main heading and opening paragraph for / and /listings. Both pages
// render an <h1> client-side (HomePage.tsx and ListingsPage.tsx), but that
// only exists once React has run — so until this block was added, `curl
// https://homesconnect.co.za/` returned a page with no main heading at all.
// The words below are the same words the visible page shows, so the served
// HTML and the rendered page say the same thing; the block is removed again
// by __hcStripSsr before React mounts, leaving the client's own <h1> as the
// only one in the live DOM.
function listingsHeading(isHome: boolean): string[] {
  if (!isHome) {
    return [
      `<h1>Property listings for sale and to rent across South Africa</h1>`,
      `<p>Browse HomesConnect property listings. Filter homes for sale or to rent by province, city, price and bedrooms — then enquire on WhatsApp.</p>`,
    ];
  }
  return [
    `<h1>Find your next home via WhatsApp</h1>`,
    `<p>South Africa's first WhatsApp-powered property search. Buyers message, get instant results, and connect directly with the seller. No app. No login. No friction.</p>`,
    `<p>Browse homes to buy or to rent, list your own property from R99 per month with no commission, look up a conveyancer, or work out a bond repayment.</p>`,
  ];
}

function buildListingsBody(listings: ListingSummary[], isHome: boolean): string {
  // No listings (the /api/listings fetch failed, or the sheet is empty) still
  // has to produce the heading — an empty return here is what left the
  // homepage with no <h1> in the served HTML in the first place.
  if (!listings.length) {
    return [`<div id="ssr-listings">`, ...listingsHeading(isHome), `</div>`].join("\n      ");
  }
  const items = listings.map((l) => {
    const locality = [localityOf(l), l.province].filter(Boolean).join(", ");
    const bits = [esc(l.priceDisplay), `${esc(l.bedrooms)} bed`, esc(l.propertyType), esc(locality)]
      .filter(Boolean)
      .join(" — ");
    return `<li><a href="/listing/${esc(encodeURIComponent(l.id))}">${esc(l.title)}</a> — ${bits}</li>`;
  });
  return [
    `<div id="ssr-listings">`,
    ...listingsHeading(isHome),
    `<h2>All ${listings.length} properties listed on HomesConnect</h2>`,
    `<ul>`,
    ...items,
    `</ul>`,
    `</div>`,
  ].join("\n      ");
}

// Replaces everything between the two SEO-FALLBACK markers with `headBlock`,
// keeping the markers themselves. Returns null when the markers aren't found
// (index.html changed shape) — the caller must then leave the response alone,
// never 500.
function replaceFallbackBlock(html: string, headBlock: string): string | null {
  const startIdx = html.indexOf(FALLBACK_START);
  if (startIdx === -1) return null;
  const startCommentEnd = html.indexOf("-->", startIdx);
  if (startCommentEnd === -1) return null;
  const endIdx = html.indexOf(FALLBACK_END, startCommentEnd);
  if (endIdx === -1) return null;

  return `${html.slice(0, startCommentEnd + 3)}\n    ${headBlock}\n    ${html.slice(endIdx)}`;
}

// Injects `block` immediately after <div id="root"></div>, followed by the call
// that strips it again before React mounts (the stripper itself is defined in
// index.html's pre-React script, so the removal logic lives in one place).
// Plain slicing, not String.replace, so `$&`-style sequences in listing copy
// can't corrupt the output.
function injectBody(html: string, block: string): string {
  if (!block) return html;
  const idx = html.indexOf(ROOT_DIV);
  if (idx === -1) return html;
  const at = idx + ROOT_DIV.length;
  const strip = `<script>window.__hcStripSsr && window.__hcStripSsr();</script>`;
  return `${html.slice(0, at)}\n      ${block}\n      ${strip}${html.slice(at)}`;
}

export default async (
  request: Request,
  context: { next: () => Promise<Response> },
): Promise<Response> => {
  const response = await context.next();

  try {
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) return response;

    const { pathname, origin } = new URL(request.url);

    let meta: RouteMeta | null = STATIC_ROUTES[pathname] || null;
    let image: string | undefined;
    let type = "website";
    let jsonLd: Record<string, unknown>[] = [];
    let bodyBlock = "";

    if (pathname === "/calculators" || pathname.startsWith("/calculators/")) {
      const tab = pathname === "/calculators" ? "bond-repayment" : pathname.split("/")[2] || "";
      jsonLd = calculatorJsonLd(tab);
    }

    if (pathname === "/" || pathname === "/listings") {
      bodyBlock = buildListingsBody(await fetchAllListings(origin), pathname === "/");
    }

    const listingMatch = pathname.match(/^\/listing\/([^/]+)\/?$/);
    if (listingMatch) {
      const l = await fetchListing(origin, decodeURIComponent(listingMatch[1]));
      if (l) {
        const locality = localityOf(l);
        const title = `${l.title} | ${locality} | HomesConnect`;
        const description = l.description
          ? l.description.slice(0, 160)
          : `${l.bedrooms} bed ${l.propertyType} for ${l.type === "rent" ? "rent" : "sale"} in ${locality}, ${l.priceDisplay}`;
        meta = { title, description, path: `/listing/${l.id}` };
        image = l.imageUrl || undefined;
        type = "product";
        jsonLd = [buildListingJsonLd(l)];
        bodyBlock = buildListingBody(l);
      }
      // l === null (unknown id, hidden row, or the fetch failed): meta stays
      // null, so index.html's generic site-wide block is served untouched and
      // React still renders its own "Listing not found" view in the browser.
    }

    const agentMatch = pathname.match(/^\/agent\/([^/]+)\/?$/);
    if (agentMatch) {
      const agent = await fetchAgent(origin, decodeURIComponent(agentMatch[1]).toLowerCase());
      if (agent) {
        const agency = agent.agency ? ` of ${agent.agency}` : "";
        const noun = agent.listingCount === 1 ? "property" : "properties";
        meta = {
          title: `${agent.name}${agent.agency ? ` — ${agent.agency}` : ""} | HomesConnect`,
          description: `${agent.name}${agency} has ${agent.listingCount} ${noun} listed on HomesConnect. Browse the listings and enquire on WhatsApp.`,
          path: `/agent/${agent.slug}`,
        };
      }
    }

    if (!meta && !bodyBlock) return response;

    const html = await response.text();

    let rewritten = html;
    if (meta) {
      const replaced = replaceFallbackBlock(html, buildHeadBlock(meta, { image, type, jsonLd }));
      // Markers missing — serve the original rather than a broken page.
      if (replaced !== null) rewritten = replaced;
    }
    rewritten = injectBody(rewritten, bodyBlock);

    const newResponse = new Response(rewritten, response);
    newResponse.headers.set("Content-Type", "text/html; charset=utf-8");
    newResponse.headers.delete("Content-Length"); // body length changed
    return newResponse;
  } catch (err) {
    console.error("seo-meta edge function error:", err);
    return response; // never break the page because SEO injection failed
  }
};
