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

// The date this site's own pages last changed, as a literal. Deliberately NOT
// derived from the build or the clock: a site whose every page claims to have
// changed this morning is worse than one with no dates at all. Update it when
// the page content actually changes.
const CONTENT_UPDATED = "2026-09-13";
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;
const CACHE_TTL_MS = 5 * 60 * 1000;

const FALLBACK_START = "<!-- SEO-FALLBACK-START";
const FALLBACK_END = "<!-- SEO-FALLBACK-END -->";
const ROOT_DIV = '<div id="root"></div>';

interface RouteMeta {
  title: string;
  description: string;
  path: string;
  /** Transactional routes that must never be indexed (see TRANSACTIONAL_ROUTES). */
  noindex?: boolean;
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
//
// /faq, /terms, /privacy, /disclaimer, /cookies and /list-conveyancer used to
// be absent here and fell through to index.html's site-wide block, which meant
// six indexable pages all served the HOMEPAGE's <title> — six duplicate titles
// in Google's eyes. They now carry their own, and each of those pages renders a
// matching client-side <Seo> (via components/LegalLayout.tsx) so an in-app
// navigation between two of them updates the title instead of leaving the
// previous route's title standing.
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
  // Identical page to /calculators above — same tab, same title, same copy. Its
  // `path` is deliberately "/calculators", so it canonicalises to the hub
  // instead of competing with it as a second self-canonical URL carrying the
  // same title. CalculatorsPage.tsx computes the same canonical client-side.
  "/calculators/bond-repayment": {
    title: "Bond Repayment Calculator — Estimate Your Monthly Instalment | HomesConnect",
    description:
      "Work out your estimated monthly bond instalment. Enter the purchase price, deposit, interest rate and term for an instant South African bond repayment estimate.",
    path: "/calculators",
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
  "/list-conveyancer": {
    title: "List Your Conveyancing Firm — Free Directory Listing | HomesConnect",
    description:
      "Add your conveyancing firm to the HomesConnect directory. Listing is completely free — there is no payment at any step — and your firm appears once reviewed.",
    path: "/list-conveyancer",
  },
  "/faq": {
    title: "Frequently Asked Questions | HomesConnect",
    description:
      "How HomesConnect works for buyers, estate agents and private sellers: what we are, what we are not, what it costs, and how to get a listing or your details removed.",
    path: "/faq",
  },
  "/terms": {
    title: "Terms of Use | HomesConnect",
    description:
      "The terms governing use of the HomesConnect property advertising portal — what we are, what we are not, lister obligations, advertising fees and liability.",
    path: "/terms",
  },
  "/privacy": {
    title: "Privacy Notice — POPIA | HomesConnect",
    description:
      "How HomesConnect collects, uses and protects personal information under POPIA, what we share with listers, how long we keep it, and your rights.",
    path: "/privacy",
  },
  "/disclaimer": {
    title: "Disclaimer | HomesConnect",
    description:
      "HomesConnect is an advertising portal, not an estate agency. We do not verify listings, hold money, or give advice. Read the full disclaimer.",
    path: "/disclaimer",
  },
  "/cookies": {
    title: "Cookie Policy | HomesConnect",
    description:
      "What cookies HomesConnect uses, why we use them, which are set by third parties, and how to control or delete them in your browser.",
    path: "/cookies",
  },
};

// Transactional routes: a seller's own portal, an offer form, a consent
// callback and a post-payment confirmation. They are deliberately absent from
// netlify/functions/sitemap.mjs and must stay out of the index — but until now
// they were also absent from STATIC_ROUTES, so each one served the HOMEPAGE's
// <title>. They get their own title and an explicit noindex, and NO body block:
// server-rendering a seller portal for crawlers would be exactly wrong.
const TRANSACTIONAL_ROUTES: Record<string, RouteMeta> = {
  "/make-offer": {
    title: "Make an Offer | HomesConnect",
    description: "Submit an offer on a HomesConnect listing.",
    path: "/make-offer",
    noindex: true,
  },
  "/seller": {
    title: "Seller Portal | HomesConnect",
    description: "Manage your HomesConnect listing and the offers you have received.",
    path: "/seller",
    noindex: true,
  },
  "/offer-consent": {
    title: "Offer Consent | HomesConnect",
    description: "Confirm your consent so your offer can be shared with the seller.",
    path: "/offer-consent",
    noindex: true,
  },
  "/listing-success": {
    title: "Listing Submitted | HomesConnect",
    description: "Your HomesConnect listing has been submitted and goes live within 48 hours.",
    path: "/listing-success",
    noindex: true,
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
    // The real date this listing was published, from the sheet's date_listed
    // column. There is no per-listing "updated" value in the data, so there is
    // no honest dateModified to give — and inventing one is the thing our own
    // scanner exists to criticise.
    datePublished: l.dateListed || undefined,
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
    // Same wording src/lib/seo.tsx's useSeo() sets client-side, so the served
    // and the hydrated head agree.
    `<meta name="robots" content="${meta.noindex ? "noindex,nofollow" : "index,follow"}" />`,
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

// ---------------------------------------------------------------------------
// The ordinary pages. Until this block existed, only /, /listings and
// /listing/:id got a body. Measured on production: /conveyancers was 6.7 KB
// with 9 readable words, no heading and no followable links — and it was not
// alone, every other non-listing route was the same shell. A page with zero
// outbound links strands any crawler that lands on it.
//
// Every h1, paragraph and list item below is copied from the page's own JSX in
// src/pages/*.tsx — the same words a person sees once React has run. Per-route
// `links` are that page's own cross-links; siteChrome() adds the Header and
// Footer nav that every page renders, which is what gets a crawler onward.
// ---------------------------------------------------------------------------

// Header.tsx's nav plus Footer.tsx's Explore / Contact / Legal columns,
// link for link. Site furniture a person sees on every page, not content
// invented for crawlers.
function siteChrome(): string[] {
  return [
    `<h2>Browse HomesConnect</h2>`,
    `<ul>`,
    `<li><a href="/">Home</a></li>`,
    `<li><a href="/listings">Listings</a></li>`,
    `<li><a href="/search">Search</a></li>`,
    `<li><a href="/calculators">Calculators</a></li>`,
    `<li><a href="/conveyancers">Conveyancers</a></li>`,
    `<li><a href="/list-property">List Property</a></li>`,
    `</ul>`,
    `<h2>Legal</h2>`,
    `<ul>`,
    `<li><a href="/faq">FAQ</a></li>`,
    `<li><a href="/terms">Terms of Use</a></li>`,
    `<li><a href="/privacy">Privacy Notice</a></li>`,
    `<li><a href="/disclaimer">Disclaimer</a></li>`,
    `<li><a href="/cookies">Cookie Policy</a></li>`,
    `</ul>`,
    `<h2>Contact</h2>`,
    `<p>HomesConnect is South Africa's first WhatsApp-powered property search. Buyers message, get instant results, and connect directly with the seller. No app. No login. No friction. WhatsApp 068 898 6081 or email hello@townconnect.co.za.</p>`,
    `<p>&copy; 2026 TownConnect (Pty) Ltd t/a HomesConnect &middot; Reg 2026/106250/07. Powered by TownConnect technology.</p>`,
  ];
}

interface StaticBody {
  h1: string;
  intro: string[];
  sections?: { h2: string; paras?: string[]; items?: string[] }[];
  links?: { href: string; label: string }[];
}

const STATIC_BODIES: Record<string, StaticBody> = {
  "/search": {
    h1: "Search Properties with AI",
    intro: [
      "Tell our assistant what you're looking for — area, price, bedrooms, features — and it'll search our live listings in real time.",
      "Plain language works: \"3 bed house in Durban under R2.5M\" is a complete search. The assistant reads the same live listing data the website shows, so a result you are given is a property that is actually advertised right now.",
      "There is no sign-up and no app. When something matches, you are handed straight to the estate agent or private seller advertising it, on WhatsApp.",
    ],
    links: [
      { href: "/listings", label: "Or browse all listings yourself" },
      { href: "/calculators", label: "Work out what you can afford first" },
    ],
  },
  "/list-property": {
    h1: "List Your Property on HomesConnect",
    intro: [
      "Fill in the details, choose a tier, and pay via PayFast. Your listing goes live on the website and the WhatsApp bot within 48 hours. Estate agents and private sellers are both welcome, and we never take commission on a sale.",
    ],
    sections: [
      {
        h2: "Listing tiers",
        items: [
          "Basic Listing — R99: 1 listing, 3 photos, bot visibility, web listing, lead notifications.",
          "Enhanced Listing — R249: 1 listing, 10 photos, priority bot results, video and tour links, analytics, 1 featured slot per month.",
        ],
      },
      {
        h2: "Before you list",
        paras: [
          "This is a private listing platform. TownConnect does not act as an estate agent or property practitioner, does not negotiate, hold deposits, or charge commission on any sale. All negotiations and the sale itself are directly between the buyer and the seller. By listing, you confirm you are entitled to sell or let this property.",
          "Listings and images are subject to review. You may upload only content you own or are authorised to use, depicting the actual property advertised. Inappropriate, explicit, unlawful, misleading or fraudulent content is prohibited. HomesConnect screens uploaded images automatically and may hold, remove, or refuse any listing at its discretion.",
        ],
      },
    ],
    links: [
      { href: "/listings", label: "See listings already on HomesConnect" },
      { href: "/terms", label: "Terms of Use" },
    ],
  },
  "/list-conveyancer": {
    h1: "List Your Conveyancing Firm",
    intro: [
      "Add your firm to the HomesConnect conveyancer directory. Listing is completely free — there is no payment at any step.",
      "Your listing will appear once reviewed, usually within 48 hours. The directory is a free public resource for buyers and sellers; HomesConnect does not recommend or endorse any firm and takes no referral fee from any listing.",
      "You will be asked to confirm that you are a practising attorney or conveyancer entitled to perform conveyancing in South Africa, and that the details you supply are accurate.",
    ],
    sections: [
      {
        h2: "What we list",
        items: [
          "Firm name and contact attorney",
          "Province where the firm is based, and the regions you serve",
          "Physical address, phone, WhatsApp, email and website",
          "LPC / practice number",
          "Practice notes — areas of focus, languages, and anything else useful",
          "Your firm's logo",
        ],
      },
    ],
    links: [
      { href: "/conveyancers", label: "See the conveyancers directory" },
      { href: "/faq", label: "Questions about the directory" },
    ],
  },
  "/conveyancers": {
    h1: "Conveyancing Attorneys",
    intro: [
      "A free public directory of conveyancers across South Africa. Find a firm by province or region and contact them directly.",
      "Conveyancers — list your firm free and be among the first listed. The directory is new, so if no firm matches your search yet, it is worth checking back as it grows.",
      "It is provided for convenience only. We do not recommend, endorse, or receive any referral fee from any firm listed. Choosing a conveyancer is entirely your decision, and the transfer itself is between you, the seller and the firm you appoint.",
    ],
    sections: [
      {
        h2: "What each entry shows",
        items: [
          "Firm name and the attorney to contact",
          "Province and the regions the firm serves",
          "Physical address, phone, WhatsApp and email",
          "LPC / practice number",
          "Practice notes — areas of focus and languages",
        ],
      },
    ],
    links: [
      { href: "/list-conveyancer", label: "List your conveyancing firm free" },
      { href: "/calculators/cost-of-buying", label: "Estimate your transfer and attorney costs" },
    ],
  },
  "/calculators": {
    h1: "Property Calculators",
    intro: [
      "Estimate your bond repayment, what you can afford, and the full upfront cash needed to buy — in seconds, no sign-up required.",
      "Three free tools: Bond Repayment, Affordability and Cost of Buying. Rates applied as at 2026-07-27, prime lending rate 10.5%.",
      "Important — these calculators provide estimates for general information only. They are not a quotation, an offer of credit, a pre-approval, or an affordability assessment as contemplated in the National Credit Act 34 of 2005. No financial or credit advice is given or intended. Interest rates, SARS transfer duty thresholds, attorney tariffs and Deeds Office fees change from time to time and the figures shown may not reflect current rates. Your actual bond, instalment and costs will be determined by your bank and your conveyancer.",
    ],
    links: [
      { href: "/calculators/bond-repayment", label: "Bond Repayment calculator" },
      { href: "/calculators/affordability", label: "Affordability calculator" },
      { href: "/calculators/cost-of-buying", label: "Cost of Buying calculator" },
    ],
  },
  "/calculators/bond-repayment": {
    h1: "Bond Repayment Calculator",
    intro: [
      "Work out your estimated monthly bond instalment. Enter the purchase price, deposit, interest rate and term for an instant South African bond repayment estimate.",
      "The prime lending rate used in this calculator is 10.5%, as at 2026-07-27. Banks typically price home loans at prime, or at a discount or premium to prime depending on your credit profile.",
      "It shows the typical bank monthly admin fee as its own line, separately from your instalment — it is never folded silently into the number you see.",
      "These figures are estimates for general information only, not a quotation or an offer of credit. Your actual bond and instalment will be determined by your bank.",
    ],
    links: [
      { href: "/calculators/affordability", label: "What can I afford?" },
      { href: "/calculators/cost-of-buying", label: "What cash do I need upfront?" },
      { href: "/listings", label: "Browse properties in your price range" },
    ],
  },
  "/calculators/affordability": {
    h1: "Bond Affordability Calculator",
    intro: [
      "Estimate the maximum home loan and purchase price you could afford in South Africa, based on your income, monthly expenses and existing debt.",
      "Banks generally apply two tests: your instalment as a share of gross income (roughly 30%), and your actual monthly surplus after expenses and debt. Whichever gives the lower amount usually sets your limit.",
      "Transfer duty, attorney fees and Deeds Office fees are paid in cash and cannot normally be added to your bond. They come out of your deposit or other available cash, so budget for them separately.",
      "These figures are estimates only and are not an affordability assessment under the National Credit Act. Your bank will make its own assessment.",
    ],
    links: [
      { href: "/calculators/bond-repayment", label: "Bond Repayment calculator" },
      { href: "/calculators/cost-of-buying", label: "Cost of Buying calculator" },
      { href: "/listings", label: "Browse properties in your price range" },
    ],
  },
  "/calculators/cost-of-buying": {
    h1: "Cost of Buying a House Calculator",
    intro: [
      "Estimate the full upfront cash needed to buy a property in South Africa: SARS transfer duty, attorney fees, bond registration and Deeds Office fees.",
      "On a R2 000 000 purchase, SARS transfer duty is R33 786. No transfer duty is payable on the portion of the price at or below R1 210 000.",
      "Transfer costs are paid in cash, separately from your bond, and are due before or at registration — they cannot normally be added to the loan.",
      "Attorney fees follow recommended guideline tariffs and individual firms may quote differently. Confirm all figures with your bank and your conveyancer before making any offer or financial commitment.",
    ],
    links: [
      { href: "/conveyancers", label: "Find a conveyancer" },
      { href: "/calculators/bond-repayment", label: "Bond Repayment calculator" },
      { href: "/calculators/affordability", label: "Affordability calculator" },
    ],
  },
  "/faq": {
    h1: "Frequently Asked Questions",
    intro: [
      "How HomesConnect works for buyers, estate agents and private sellers. Last updated: June 2026.",
    ],
    sections: [
      {
        h2: "About HomesConnect",
        items: [
          "What is HomesConnect? HomesConnect is a property advertising portal. We display property listings from estate agents and private sellers across South Africa, and we help interested buyers connect directly with the person advertising the property. You can browse listings on our website or search using our WhatsApp assistant.",
          "Is HomesConnect an estate agency? No. HomesConnect is not an estate agency and is not your estate agent. We do not market property on your behalf, negotiate, advise on price or terms, or represent any buyer or seller. We provide an advertising and connection service only.",
          "Does HomesConnect sell property or handle the sale? No. We are an advertising platform. No sale, offer, or agreement happens on HomesConnect. Any transaction takes place between the buyer and the seller, and their chosen professionals, entirely outside HomesConnect.",
          "Does HomesConnect hold any money or deposits? No. We never hold, receive, or handle any purchase money, deposit, or trust funds. The only payments we receive are advertising fees from listers.",
        ],
      },
      {
        h2: "For buyers",
        items: [
          "How do I find a property? Browse listings on the website, or message our WhatsApp assistant and describe what you are looking for.",
          "How do I contact the seller or agent? Each listing lets you connect with the lister directly, through the website or the WhatsApp assistant. You then deal with the estate agent or private seller directly.",
          "Does it cost me anything as a buyer? No. Browsing listings and connecting with listers is free for buyers.",
          "Is the information on a listing guaranteed? No. Listings are advertisements supplied by the agent or private seller who placed them. Always verify the details directly with the lister before making any decision.",
          "What happens to my information when I enquire? Your contact details and your enquiry are shared with the relevant lister so they can respond to you, and are processed in line with our Privacy Notice.",
        ],
      },
      {
        h2: "For agents and private sellers",
        items: [
          "Who can advertise on HomesConnect? Registered estate agents and private sellers advertising their own property, subject to our Terms of Use.",
          "What does HomesConnect do for me? We advertise your listing on our website and through our WhatsApp assistant, and send interested buyers directly to you. We are a connection channel, not an agent.",
          "Do you take commission? No. We charge a flat advertising fee. We never take commission on a property sale.",
          "Am I responsible for my listing's accuracy? Yes. You are responsible for ensuring your listing is accurate, lawful, and that you are entitled to advertise the property.",
        ],
      },
      {
        h2: "Conveyancers directory, privacy and removal",
        items: [
          "What is the conveyancers directory? A free directory of conveyancing attorneys, provided for convenience only. We do not recommend, endorse, or receive any referral fee from any firm listed.",
          "How do I get my listing or my personal information removed? Contact us at hello@townconnect.co.za and we will action removal requests promptly, in line with POPIA.",
        ],
      },
    ],
    links: [
      { href: "/privacy", label: "Privacy Notice" },
      { href: "/terms", label: "Terms of Use" },
    ],
  },
  "/terms": {
    h1: "Terms of Use",
    intro: [
      "Last updated: June 2026.",
      "HomesConnect is operated by TownConnect (Pty) Ltd (Registration number 2026/106250/07), a company incorporated in South Africa.",
      "HomesConnect is a property advertising portal. We are not an estate agency, do not act as an estate agent or property practitioner, and are not a party to any dealing or transaction between a buyer and a lister. We do not hold or handle any purchase money, deposit, or trust funds.",
      "Listings are advertisements supplied by estate agents and private sellers, who are responsible for their accuracy and lawfulness. We charge a flat advertising fee and never take commission on a sale. These terms are governed by South African law.",
    ],
    sections: [
      {
        h2: "What these terms cover",
        items: [
          "1. About these terms",
          "2. What HomesConnect is",
          "3. What HomesConnect is not",
          "4. No money held",
          "5. Listings are advertisements",
          "6. Connecting with listers",
          "7. Lister obligations",
          "8. Advertising fees",
          "9. Conveyancers directory",
          "10. Intellectual property",
          "11. Limitation of liability",
          "12. Indemnity",
          "13. Changes",
          "14. Governing law",
          "15. Contact",
        ],
      },
    ],
    links: [
      { href: "/privacy", label: "Privacy Notice" },
      { href: "/disclaimer", label: "Disclaimer" },
    ],
  },
  "/privacy": {
    h1: "Privacy Notice",
    intro: [
      "Last updated: June 2026. We do not sell your personal information.",
      "HomesConnect is operated by TownConnect (Pty) Ltd (Registration number 2026/106250/07). Information Officer: Stephen Phillip Earle. Email hello@townconnect.co.za, telephone 068 898 6081.",
      "This Privacy Notice explains how HomesConnect collects, uses, and protects personal information in line with the Protection of Personal Information Act 4 of 2013 (POPIA).",
      "From buyers we collect name, contact details and the content of your enquiry or WhatsApp message. From listers we collect name, contact details and the listing information you supply for advertising. Automatically we collect basic usage and analytics data, such as pages viewed and searches made.",
      "We process it to display listings and operate the advertising portal, to connect interested buyers with the relevant lister by sharing the enquiry and contact details with that lister, to respond to you and provide support, to improve the Platform, and to comply with the law.",
      "You have the right to access, correct and delete your personal information, to object to processing, and to complain to the Information Regulator of South Africa.",
    ],
    sections: [
      {
        h2: "What this notice covers",
        items: [
          "1. Introduction",
          "2. Information we collect",
          "3. Why we process it",
          "4. Who we share it with",
          "5. WhatsApp assistant",
          "6. Storage and security",
          "7. Retention",
          "8. Your rights",
          "9. Complaints to the Regulator",
          "10. Changes",
        ],
      },
    ],
    links: [
      { href: "/terms", label: "Terms of Use" },
      { href: "/cookies", label: "Cookie Policy" },
    ],
  },
  "/disclaimer": {
    h1: "Disclaimer",
    intro: ["Last updated: June 2026."],
    sections: [
      {
        h2: "1. Advertising portal only",
        paras: [
          "HomesConnect is a property advertising portal. We are not an estate agency, do not act as an estate agent or property practitioner, and are not a party to any dealing or transaction between a buyer and a lister.",
        ],
      },
      {
        h2: "2. No warranty on listings",
        paras: [
          "Listings are advertisements supplied by estate agents and private sellers. They are responsible for their accuracy. We do not verify listings and give no warranty, express or implied, as to the accuracy, completeness, lawfulness, or availability of any listing or property. Always verify details directly with the lister.",
        ],
      },
      {
        h2: "3. No money held",
        paras: ["We do not hold or handle any purchase money, deposit, or trust funds."],
      },
      {
        h2: "4. No advice",
        paras: [
          "Nothing on the Platform constitutes legal, financial, property, or professional advice. Obtain your own independent advice before making any decision.",
        ],
      },
      {
        h2: "5. Third parties",
        paras: [
          "Any directory of conveyancers or other professionals, and any third-party links, are provided for convenience only and do not amount to a recommendation or endorsement.",
        ],
      },
      {
        h2: "6. Limitation",
        paras: [
          "To the extent permitted by law, we are not liable for any loss or damage arising from use of the Platform or reliance on any listing. This disclaimer should be read with our Terms of Use.",
        ],
      },
    ],
    links: [
      { href: "/terms", label: "Terms of Use" },
      { href: "/faq", label: "Frequently Asked Questions" },
    ],
  },
  "/cookies": {
    h1: "Cookie Policy",
    intro: ["Last updated: June 2026."],
    sections: [
      {
        h2: "1. What cookies are",
        paras: [
          "Cookies are small files placed on your device that help a website work and help us understand how it is used.",
        ],
      },
      {
        h2: "2. How we use them",
        paras: [
          "We use cookies and similar technologies for essential site functioning and for basic analytics — to understand which listings and searches are popular, so we can improve the Platform. We do not use cookies to sell your data.",
        ],
      },
      {
        h2: "3. Third parties",
        paras: [
          "Some cookies may be set by third-party providers we use to run and host the Platform.",
        ],
      },
      {
        h2: "4. Managing cookies",
        paras: [
          "You can control or delete cookies through your browser settings. Disabling some cookies may affect how the Platform works.",
        ],
      },
      {
        h2: "5. More information",
        paras: [
          "For how we handle personal information generally, see our Privacy Notice.",
        ],
      },
    ],
    links: [
      { href: "/privacy", label: "Privacy Notice" },
      { href: "/terms", label: "Terms of Use" },
    ],
  },
};

function renderStaticBody(body: StaticBody): string {
  const parts = [`<div id="ssr-static">`, `<h1>${esc(body.h1)}</h1>`];
  for (const p of body.intro) parts.push(`<p>${esc(p)}</p>`);

  for (const section of body.sections || []) {
    parts.push(`<h2>${esc(section.h2)}</h2>`);
    for (const p of section.paras || []) parts.push(`<p>${esc(p)}</p>`);
    if (section.items && section.items.length) {
      parts.push(`<ul>`, ...section.items.map((i) => `<li>${esc(i)}</li>`), `</ul>`);
    }
  }

  if (body.links && body.links.length) {
    parts.push(`<ul>`);
    for (const l of body.links) {
      parts.push(`<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`);
    }
    parts.push(`</ul>`);
  }

  parts.push(...siteChrome());
  parts.push(`</div>`);
  return parts.join("\n      ");
}

// CollectionPage + ItemList for /listings — the same gap CarsConnect's
// /used-cars had. The page carried only index.html's site-wide Organization and
// WebSite graph, so nothing said that /listings is itself a list of properties.
//
// ListItem carries position + url ONLY: Google's documented "summary page"
// form, where the list names its members and each member's own page carries the
// detail — which here is the RealEstateListing schema buildListingJsonLd()
// already emits on /listing/:id. The titles it would otherwise repeat are in
// the visible body block directly above it.
function buildCollectionJsonLd(listings: ListingSummary[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Property listings",
    description:
      "Houses and apartments for sale and to rent across South Africa, listed on HomesConnect.",
    url: `${SITE_URL}/listings`,
    dateModified: CONTENT_UPDATED,
    isPartOf: { "@type": "WebSite", name: "HomesConnect", url: SITE_URL },
    mainEntity: {
      "@type": "ItemList",
      name: "Properties listed on HomesConnect",
      numberOfItems: listings.length,
      itemListOrder: "https://schema.org/ItemListUnordered",
      itemListElement: listings.map((l, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${SITE_URL}/listing/${encodeURIComponent(l.id)}`,
      })),
    },
  };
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

    let meta: RouteMeta | null =
      STATIC_ROUTES[pathname] || TRANSACTIONAL_ROUTES[pathname] || null;
    let image: string | undefined;
    let type = "website";
    let jsonLd: Record<string, unknown>[] = [];
    let bodyBlock = "";

    if (pathname === "/calculators" || pathname.startsWith("/calculators/")) {
      const tab = pathname === "/calculators" ? "bond-repayment" : pathname.split("/")[2] || "";
      jsonLd = calculatorJsonLd(tab);
    }

    if (pathname === "/" || pathname === "/listings") {
      const listings = await fetchAllListings(origin);
      bodyBlock = buildListingsBody(listings, pathname === "/");
      // Schema for the listings index as a whole. The homepage keeps
      // index.html's site-wide Organization/WebSite graph and is not itself a
      // collection page, so this is /listings only.
      if (pathname === "/listings" && listings.length) {
        jsonLd = [buildCollectionJsonLd(listings)];
      }
    }

    // Every other static route: the same treatment / and /listings already had.
    // TRANSACTIONAL_ROUTES deliberately get no body — head meta and noindex only.
    if (!bodyBlock && STATIC_BODIES[pathname]) {
      bodyBlock = renderStaticBody(STATIC_BODIES[pathname]);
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
