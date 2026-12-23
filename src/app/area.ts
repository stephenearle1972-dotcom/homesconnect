// The area chosen with the area chip (a town, or all areas). Kept on this
// phone only. Towns come from the live listings; blank and "UNKNOWN" towns are
// left out of the list (those homes still show under "All areas").
import { useEffect, useState } from 'react';
import type { Listing } from '../lib/types';

const KEY = 'homesconnect_area';
const listeners = new Set<() => void>();
let memory: string | null = null;

function read(): string {
  try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
}

export function useArea(): [string, (a: string) => void] {
  const [, rerender] = useState(0);
  useEffect(() => {
    const l = () => rerender(n => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  const area = (memory ??= read());
  const set = (a: string) => {
    memory = a;
    try { if (a) localStorage.setItem(KEY, a); else localStorage.removeItem(KEY); } catch { /* this visit only */ }
    listeners.forEach(l => l());
  };
  return [area, set];
}

export function townOf(l: Listing): string {
  const c = (l.city || '').trim();
  return c && c.toUpperCase() !== 'UNKNOWN' ? c : '';
}

export interface Town { name: string; province: string; count: number }

export function towns(homes: Listing[]): Town[] {
  const m = new Map<string, Town>();
  for (const l of homes) {
    const name = townOf(l);
    if (!name) continue;
    const t = m.get(name) ?? { name, province: l.province, count: 0 };
    t.count += 1;
    m.set(name, t);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The chosen area only counts if some home is there; an old choice never empties the app. */
export function inArea(homes: Listing[], area: string): Listing[] {
  if (!area) return homes;
  const here = homes.filter(l => townOf(l) === area);
  return here.length ? here : homes;
}
