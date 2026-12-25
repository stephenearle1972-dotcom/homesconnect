// Saved homes (the heart). Kept on this phone only (localStorage), never sent
// anywhere. Shared by every screen through a tiny subscription.
import { useEffect, useState } from 'react';

const KEY = 'homesconnect_saved';
const listeners = new Set<() => void>();

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
  } catch { return []; }
}
function write(ids: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* private mode: kept for this visit only */ }
  memory = ids;
  listeners.forEach(l => l());
}
let memory: string[] | null = null;
const current = () => (memory ??= read());

export interface Saved {
  ids: string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  remove: (id: string) => void;
}

export function useSaved(): Saved {
  const [, rerender] = useState(0);
  useEffect(() => {
    const l = () => rerender(n => n + 1);
    listeners.add(l);
    // Another tab saved something: pick it up.
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) { memory = read(); l(); } };
    window.addEventListener('storage', onStorage);
    return () => { listeners.delete(l); window.removeEventListener('storage', onStorage); };
  }, []);
  const ids = current();
  return {
    ids,
    has: id => ids.includes(id),
    toggle: id => write(ids.includes(id) ? ids.filter(x => x !== id) : [id, ...ids]),
    remove: id => write(ids.filter(x => x !== id)),
  };
}
