// The phone app's listings: the website's own loader (src/lib/loadListings.ts),
// which fetches the Google Sheet and keeps it in memory for 5 minutes at most.
// Never in the service worker or phone storage, so a sold or removed home
// never shows from an old copy.
import { useEffect, useState } from 'react';
import type { Listing } from '../lib/types';
import { loadListings } from '../lib/loadListings';

let last: Listing[] | null = null;

/** The listings already loaded in this visit, if any (to show a home at once while the fresh copy loads). */
export function peekHomes(): Listing[] | null {
  return last;
}

export function useAllHomes(): { homes: Listing[]; loading: boolean } {
  const [state, setState] = useState<{ homes: Listing[]; loading: boolean }>({ homes: last ?? [], loading: !last });
  useEffect(() => {
    let live = true;
    loadListings().then(rows => {
      last = rows;
      if (live) setState({ homes: rows, loading: false });
    });
    return () => { live = false; };
  }, []);
  return state;
}
