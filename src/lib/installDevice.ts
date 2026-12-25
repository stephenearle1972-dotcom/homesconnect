// Which install help a visitor needs: the Home banner and the /app page.
// Copied from CarsConnect (src/lib/installDevice.ts), which copied the
// vaalwaterconnect town app, so all our apps behave the same. Pure, so it can be
// tested (scripts/install-check.mjs). A wrong guess must still be
// usable, so /app also says what to do when a button isn't where we point.

export type InstallCase =
  | 'installed'        // opened from the home-screen icon
  | 'android'          // Chrome, Samsung Internet, Edge, Firefox...
  | 'ios-safari'
  | 'ios-browser'      // Chrome, Edge, Firefox... on iPhone (can install from iOS 16.4)
  | 'in-app-ios'       // inside WhatsApp, Facebook, Instagram...: cannot install
  | 'in-app-android'
  | 'desktop';

export interface Device {
  kind: InstallCase;
  browser: 'safari' | 'chrome' | 'edge' | 'firefox' | 'samsung' | 'other';
  tablet: boolean;     // iPad: Share is at the top, not the bottom
  newSafari: boolean;  // Safari 26+: Share can sit behind the ⋯ button
  app: string | null;  // the app whose built-in browser this is, when known
  oldIos: boolean;     // before iOS 16.4 only Safari can add to the Home Screen
}

const IN_APP: Array<[RegExp, string]> = [
  [/WhatsApp/i, 'WhatsApp'], [/Instagram/i, 'Instagram'], [/FBAN|FBAV|FB_IAB|\bFBIOS\b|Messenger/i, 'Facebook'],
  [/BytedanceWebview|musical_ly|TikTok/i, 'TikTok'], [/LinkedInApp/i, 'LinkedIn'], [/Snapchat/i, 'Snapchat'],
  [/Twitter/i, 'X'], [/\bGSA\//, 'Google'],
];

export function detectDevice(ua: string, env: { standalone?: boolean; touchPoints?: number } = {}): Device {
  // An iPad asking for desktop pages says it is a Mac, but Macs have no touch screen.
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && (env.touchPoints || 0) > 1);
  const ios = ipad || /iPhone|iPod/.test(ua);
  const app = IN_APP.find(([re]) => re.test(ua))?.[1] ?? null;
  const browser: Device['browser'] =
    /EdgiOS|EdgA|Edg\//.test(ua) ? 'edge'
      : /FxiOS|Firefox/.test(ua) ? 'firefox'
        : /SamsungBrowser/.test(ua) ? 'samsung'
          : /OPT\/|OPiOS|OPR\/|DuckDuckGo|Ddg\/|YaBrowser/.test(ua) ? 'other'
            : /CriOS|Chrome/.test(ua) ? 'chrome'
              : /Safari/.test(ua) ? 'safari' : 'other';
  const v = ios ? ua.match(/OS (\d+)_(\d+)/) : null;
  const oldIos = !!v && (Number(v[1]) < 16 || (Number(v[1]) === 16 && Number(v[2]) < 4));
  const newSafari = browser === 'safari' && Number(ua.match(/Version\/(\d+)/)?.[1] || 0) >= 26;
  const d = (kind: InstallCase): Device => ({ kind, browser, tablet: ipad, newSafari, app, oldIos });

  if (env.standalone) return d('installed');
  if (ios) {
    // Apps' built-in browsers usually leave "Safari" out of their name.
    if (app || !/Safari\//.test(ua)) return d('in-app-ios');
    if (browser === 'safari') return d('ios-safari');
    return d(oldIos ? 'in-app-ios' : 'ios-browser');
  }
  if (/Android/.test(ua)) return d(app || /; wv\)/.test(ua) ? 'in-app-android' : 'android');
  return d('desktop');
}

// ---- The Home banner --------------------------------------------------------

/** "Not now" hides the banner for this long. */
export const BANNER_SNOOZE_MS = 7 * 24 * 3600 * 1000;
/** The banner appears this long after Home opens, not the instant the page loads. */
export const BANNER_DELAY_MS = 3000;

export type BannerKind = 'android' | 'ios' | null;

/**
 * Which banner (if any) Home shows. Phones and tablets only (a touch screen):
 * computers never get it, even in a narrow window.
 *  - android: only once Chrome has offered to install (its install dialog is
 *    what the button opens). Chrome stops offering once the app is installed.
 *  - ios: Safari, or Chrome etc. on iOS 16.4+, which can Add to Home Screen.
 */
export function bannerKind(s: {
  device: Device;
  touch: boolean;
  canPrompt: boolean;
  dismissedAt: number;
  now: number;
}): BannerKind {
  const { device, touch, canPrompt, dismissedAt, now } = s;
  if (!touch || device.kind === 'installed' || device.kind === 'desktop') return null;
  if (dismissedAt && now - dismissedAt < BANNER_SNOOZE_MS) return null;
  if (canPrompt) return 'android';
  if (device.kind === 'ios-safari' || device.kind === 'ios-browser') return 'ios';
  return null;
}
