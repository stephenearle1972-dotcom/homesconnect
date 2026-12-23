// When does the phone app layout show? Phone-width screens (under 768 px) and
// the installed app at any size. Computers and tablets get the website exactly
// as before. Same rule as CarsConnect (src/lib/appLayout.ts).
import { useEffect, useState } from 'react';
import { isStandalone } from './pwa';

export const PHONE_QUERY = '(max-width: 767px)';
const STANDALONE_QUERY = '(display-mode: standalone)';

export function wantsAppLayout(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(PHONE_QUERY).matches || isStandalone();
}

export function useAppLayout(): boolean {
  const [app, setApp] = useState(wantsAppLayout);
  useEffect(() => {
    if (!window.matchMedia) return;
    const queries = [window.matchMedia(PHONE_QUERY), window.matchMedia(STANDALONE_QUERY)];
    const update = () => setApp(wantsAppLayout());
    queries.forEach(q => q.addEventListener('change', update));
    return () => queries.forEach(q => q.removeEventListener('change', update));
  }, []);
  return app;
}
