// Filters for the Homes screen, kept in the address (?type=sale&beds=3...), so
// a filtered list can be shared and Back returns to it. Same rules as the
// website's Listings page (src/pages/ListingsPage.tsx).
import type { Listing } from '../lib/types';
import { townOf } from './area';

export type Sort = 'newest' | 'price_asc' | 'price_desc';
export interface HomeFilters {
  type?: 'sale' | 'rent';
  town?: string;
  ptype?: string;
  beds?: number;
  max?: number;
  q?: string;
  pool?: boolean;
  garden?: boolean;
  pets?: boolean;
  sort?: Sort;
}

export function filtersFromQuery(p: URLSearchParams): HomeFilters {
  const n = (k: string) => { const v = Number(p.get(k)); return Number.isFinite(v) && v > 0 ? v : undefined; };
  const type = p.get('type');
  const sort = p.get('sort');
  return {
    type: type === 'sale' || type === 'rent' ? type : undefined,
    town: p.get('town') || undefined,
    ptype: p.get('ptype') || undefined,
    beds: n('beds'),
    max: n('max'),
    q: p.get('q') || undefined,
    pool: p.get('pool') === '1' || undefined,
    garden: p.get('garden') === '1' || undefined,
    pets: p.get('pets') === '1' || undefined,
    sort: sort === 'price_asc' || sort === 'price_desc' ? sort : undefined,
  };
}

export function filtersToQuery(f: HomeFilters): string {
  const p = new URLSearchParams();
  if (f.type) p.set('type', f.type);
  if (f.town) p.set('town', f.town);
  if (f.ptype) p.set('ptype', f.ptype);
  if (f.beds) p.set('beds', String(f.beds));
  if (f.max) p.set('max', String(f.max));
  if (f.q) p.set('q', f.q);
  if (f.pool) p.set('pool', '1');
  if (f.garden) p.set('garden', '1');
  if (f.pets) p.set('pets', '1');
  if (f.sort && f.sort !== 'newest') p.set('sort', f.sort);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** How many filters are on (for the "Filters (2)" button). Sort and search don't count. */
export function filterCount(f: HomeFilters): number {
  return [f.type, f.town, f.ptype, f.beds, f.max, f.pool, f.garden, f.pets].filter(Boolean).length;
}

const listedAt = (l: Listing) => new Date(l.dateListed).getTime() || 0;

export function applyFilters(all: Listing[], f: HomeFilters): Listing[] {
  const q = (f.q || '').trim().toLowerCase();
  const out = all.filter(l => {
    if (f.type && l.type !== f.type) return false;
    if (f.town && townOf(l) !== f.town) return false;
    if (f.ptype && l.propertyType.toLowerCase() !== f.ptype.toLowerCase()) return false;
    if (f.beds && l.bedrooms < f.beds) return false;
    if (f.max && l.price > f.max) return false;
    if (f.pool && !l.pool) return false;
    if (f.garden && !l.garden) return false;
    if (f.pets && !l.petFriendly) return false;
    if (q) {
      const hay = `${l.title} ${l.suburb} ${l.city} ${l.province} ${l.propertyType} ${l.description} ${l.agentAgency}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  if (f.sort === 'price_asc') out.sort((a, b) => a.price - b.price);
  else if (f.sort === 'price_desc') out.sort((a, b) => b.price - a.price);
  else out.sort((a, b) => listedAt(b) - listedAt(a));
  return out;
}

/** Property types in stock, most common first (the Home tiles and the filter). */
export function propertyTypes(all: Listing[]): Array<{ name: string; count: number }> {
  // "house" and "House" are one type; shown as "House".
  const m = new Map<string, number>();
  all.forEach(l => { const t = typeName(l.propertyType); if (t) m.set(t, (m.get(t) || 0) + 1); });
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function typeName(raw: string): string {
  const t = raw.trim().toLowerCase();
  return t ? t.replace(/(^|\s)\S/g, c => c.toUpperCase()) : '';
}

export const PRICE_STEPS = [500_000, 1_000_000, 1_500_000, 2_000_000, 3_000_000, 5_000_000, 10_000_000];

/** R1.5m, R500k */
export function randShort(n: number): string {
  if (n >= 1_000_000) return 'R' + String(+(n / 1_000_000).toFixed(1)).replace(/\.0$/, '') + 'm';
  if (n >= 1000) return 'R' + Math.round(n / 1000) + 'k';
  return 'R' + n;
}
