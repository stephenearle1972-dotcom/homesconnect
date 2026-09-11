// Server-side mirror of src/lib/loadListings.ts — the single source of truth
// for "which rows are publicly visible" on the Node side.
//
// Why this exists: the edge SEO function, /api/listings, /api/agents and the
// dynamic sitemap all have to agree, row for row, with what React renders in
// the browser. If they drift we either hide live stock from crawlers or (far
// worse) publish a row the site deliberately hides. So mapRow() and isPublic()
// below are deliberate, field-for-field ports of src/lib/loadListings.ts —
// change one, change the other.
//
// Data access is delegated to _lib/listings.js (quoted-field CSV parser +
// 5-minute per-container cache), which go.js and enquiry.js already use.

import { loadAllListings } from './listings.js';

function toBool(v) {
  if (!v) return false;
  const s = v.toString().trim().toLowerCase();
  return s === 'yes' || s === 'true' || s === '1';
}

function toInt(v) {
  if (!v) return 0;
  const n = parseInt(String(v).replace(/[^\d-]/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
}

// Port of src/lib/slug.ts toSlug() — agent page URLs are built from this on
// the client, so the sitemap and edge function must produce identical slugs.
export function toSlug(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

// Port of src/lib/loadListings.ts mapRow(). Header-keyed row in, Listing out.
function mapRow(row) {
  return {
    id: (row.id || '').trim(),
    type: row.type === 'rent' ? 'rent' : 'sale',
    status: row.status || 'active',
    tier: row.tier || 'basic',
    title: row.title || '',
    price: toInt(row.price),
    priceDisplay: row.price_display || row.priceDisplay || '',
    bedrooms: toInt(row.bedrooms),
    bathrooms: toInt(row.bathrooms),
    garage: toInt(row.garage),
    garden: toBool(row.garden),
    pool: toBool(row.pool),
    petFriendly: toBool(row.pet_friendly || row.petFriendly),
    propertyType: row.property_type || row.propertyType || '',
    suburb: row.suburb || '',
    city: row.city || '',
    province: row.province || '',
    description: row.description || '',
    imageUrl: row.imageUrl || row.image_url || '',
    image2: row.image2 || '',
    image3: row.image3 || '',
    agentName: row.agent_name || row.agentName || '',
    agentAgency: row.agent_agency || row.agentAgency || '',
    featured: toBool(row.featured),
    dateListed: row.date_listed || row.dateListed || '',
    sellerType: row.seller_type === 'private' ? 'private' : 'agent',
    sizeSqm: toInt(row.size_sqm),
    moderation: (row.moderation || '').trim().toLowerCase(),
  };
}

// Port of src/lib/loadListings.ts isPublic(). Active (or blank) AND moderation
// approved (or blank — grandfathered). Anything else stays invisible: pending
// payment, archived, flagged and rejected rows must never reach a crawler.
function isPublic(l) {
  const statusOk = !l.status || l.status === 'active';
  const modOk = !l.moderation || l.moderation === 'approved';
  return statusOk && modOk && !!l.id;
}

export async function loadPublicListings() {
  const rows = await loadAllListings();
  return rows.map(mapRow).filter(isPublic);
}

// Wire shapes. Both deliberately omit agent_phone, whatsapp, agent_email and
// address: those are contact/PII columns that exist in the sheet but must not
// leave the server through a machine-readable endpoint. Contact happens via
// go.js, which logs the click and never exposes the raw number.
export function publicListing(l) {
  return {
    id: l.id,
    type: l.type,
    tier: l.tier,
    title: l.title,
    price: l.price,
    priceDisplay: l.priceDisplay,
    bedrooms: l.bedrooms,
    bathrooms: l.bathrooms,
    garage: l.garage,
    garden: l.garden,
    pool: l.pool,
    petFriendly: l.petFriendly,
    propertyType: l.propertyType,
    suburb: l.suburb,
    city: l.city,
    province: l.province,
    description: l.description,
    imageUrl: l.imageUrl,
    image2: l.image2,
    image3: l.image3,
    agentName: l.agentName,
    agentAgency: l.agentAgency,
    agentSlug: l.sellerType === 'agent' && l.agentName ? toSlug(l.agentName) : '',
    sellerType: l.sellerType,
    featured: l.featured,
    dateListed: l.dateListed,
    sizeSqm: l.sizeSqm,
  };
}

// Collection shape — only what the sitemap and the SSR index blocks need.
export function publicSummary(l) {
  return {
    id: l.id,
    title: l.title,
    price: l.price,
    priceDisplay: l.priceDisplay,
    type: l.type,
    propertyType: l.propertyType,
    bedrooms: l.bedrooms,
    bathrooms: l.bathrooms,
    suburb: l.suburb,
    city: l.city,
    province: l.province,
    imageUrl: l.imageUrl,
    dateListed: l.dateListed,
    agentAgency: l.agentAgency,
    description: (l.description || '').slice(0, 300),
  };
}

// Agent pages are derived from live listings — there is no separate "is this
// agent live" flag, so an agent exists exactly as long as they have a visible
// listing. Private sellers are excluded on purpose: /agent/<their-name> does
// resolve client-side, but pushing a private individual's name into the
// sitemap and into crawler-visible <title>s is not something the platform
// should do on their behalf.
export function deriveAgents(listings) {
  const byslug = new Map();
  for (const l of listings) {
    if (l.sellerType !== 'agent') continue;
    const name = (l.agentName || '').trim();
    if (!name) continue;
    const slug = toSlug(name);
    if (!slug) continue;
    const existing = byslug.get(slug);
    if (existing) {
      existing.listingCount += 1;
      if (!existing.agency && l.agentAgency) existing.agency = l.agentAgency;
    } else {
      byslug.set(slug, { slug, name, agency: l.agentAgency || '', listingCount: 1 });
    }
  }
  return [...byslug.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}
