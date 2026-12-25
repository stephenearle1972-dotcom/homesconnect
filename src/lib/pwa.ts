// The HomesConnect app: the website saved to a phone's home screen, with its
// own icon, opening full screen. Same approach as CarsConnect (src/app/pwa.ts)
// and the town apps: a self-updating service worker with a kill switch
// (public/sw.js, scripts/sw-kill.js, docs/app.md).
//
// Phones and the installed app only: computers never register the service
// worker. The /app page adds just the manifest on computers, so Chrome can
// offer "Install on this computer" there.

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __hcInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

const INSTALL_EVENT = 'homesconnect-install-ready';

/** Opened from the home-screen icon (Android, or iPhone's navigator.standalone). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return !!window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** A phone or tablet (touch screen), or the installed app. Not a computer, even a narrow window. */
export function isPhone(): boolean {
  if (typeof window === 'undefined') return false;
  return isStandalone() || !!window.matchMedia?.('(pointer: coarse)').matches;
}

/** Called from main.tsx before React mounts, so the browser's one-time offer is never missed. */
export function captureInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own "Install" button instead
    window.__hcInstallPrompt = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event(INSTALL_EVENT));
  });
  window.addEventListener('appinstalled', () => {
    window.__hcInstallPrompt = null;
    window.dispatchEvent(new Event(INSTALL_EVENT));
  });
}

export function onInstallChange(cb: () => void): () => void {
  window.addEventListener(INSTALL_EVENT, cb);
  return () => window.removeEventListener(INSTALL_EVENT, cb);
}

/** Android/Chrome: has the browser offered to install (and we are not installed)? */
export function canPromptInstall(): boolean {
  return !!window.__hcInstallPrompt && !isStandalone();
}

/** Opens Chrome's own install dialog. The browser allows this once per offer. */
export async function promptInstall(): Promise<boolean> {
  const e = window.__hcInstallPrompt;
  if (!e) return false;
  window.__hcInstallPrompt = null;
  await e.prompt();
  const choice = await e.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
  window.dispatchEvent(new Event(INSTALL_EVENT));
  return choice.outcome === 'accepted';
}

/** Just the manifest link: what Chrome needs before it offers to install. */
export function addManifestLink(): void {
  if (typeof document === 'undefined' || document.querySelector('link[rel="manifest"]')) return;
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = '/manifest.webmanifest';
  document.head.appendChild(link);
}

// Pages where someone may be typing: never reload these underneath them.
const FORM_PAGES = ['/list-property', '/list-conveyancer', '/make-offer', '/seller', '/offer-consent', '/calculators', '/search'];
/** An installed app can sit in the background for days. Coming back after this long reloads it, so listings are current. */
export const STALE_AFTER_MS = 30 * 60 * 1000;

function refreshWhenBackAfterAWhile(): void {
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    const path = window.location.pathname;
    if (away >= STALE_AFTER_MS && !FORM_PAGES.some(p => path === p || path.startsWith(p + '/'))) window.location.reload();
  });
}

let setupDone = false;

/** Manifest link + service worker, on phones and in the installed app. Runs once, from main.tsx. */
export function setUpInstallableApp(): void {
  if (setupDone || typeof document === 'undefined' || !isPhone()) return;
  setupDone = true;

  addManifestLink();
  if (isStandalone()) refreshWhenBackAfterAWhile();

  // Only in a real build: the dev server would fight a service worker.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // A new version took over: reload once so the page and its files match.
    // Skipped on the very first install (nothing old to replace).
    if (!hadController || reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  navigator.serviceWorker.register('/sw.js').catch(() => { /* the site works fine without it */ });
}
