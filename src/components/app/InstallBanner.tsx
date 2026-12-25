// "Get the HomesConnect app" card at the top of the Home page, on phones.
// Same behaviour as CarsConnect's src/app/InstallBanner.tsx:
//  - Android/Chrome: an "Install" button that opens Chrome's install dialog,
//    once Chrome has offered to install.
//  - iPhone/iPad: "Tap Share, then Add to Home Screen", plus a link to /app.
//  - Appears a few seconds after Home opens. "Not now" hides it for 7 days.
//  - Never in the installed app, never on a computer.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BANNER_DELAY_MS, bannerKind, detectDevice } from '../../lib/installDevice';
import { canPromptInstall, isStandalone, onInstallChange, promptInstall } from '../../lib/pwa';
import { ShareIcon } from './icons';

const DISMISS_KEY = 'homesconnect_install_dismissed_at';

function dismissedAt(): number {
  try { return Number(localStorage.getItem(DISMISS_KEY) || 0) || 0; } catch { return 0; }
}

// Once the delay has passed in this visit, coming back to Home shows it straight away.
let waitedThisVisit = false;

export default function InstallBanner() {
  const [, rerender] = useState(0);
  const [ready, setReady] = useState(waitedThisVisit);
  const [closed, setClosed] = useState(false);

  useEffect(() => onInstallChange(() => rerender(n => n + 1)), []);
  useEffect(() => {
    if (ready) return;
    const t = window.setTimeout(() => { waitedThisVisit = true; setReady(true); }, BANNER_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [ready]);

  if (!ready || closed) return null;
  const kind = bannerKind({
    device: detectDevice(navigator.userAgent || '', { standalone: isStandalone(), touchPoints: navigator.maxTouchPoints }),
    touch: !!window.matchMedia?.('(pointer: coarse)').matches,
    canPrompt: canPromptInstall(),
    dismissedAt: dismissedAt(),
    now: Date.now(),
  });
  if (!kind) return null;

  const notNow = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* private mode: hides for this visit only */ }
    setClosed(true);
  };

  return (
    <section aria-label="Get the HomesConnect app" data-testid="install-banner" className="mx-4 mt-4 rounded-2xl bg-bg-card border border-border-soft p-4 shadow-elev">
      <div className="flex gap-3 items-start">
        <img src="/app/icon-192.png" alt="" width={48} height={48} className="w-12 h-12 rounded-xl flex-none" />
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold text-white leading-tight">Get the HomesConnect app</h2>
          {kind === 'android' ? (
            <p className="text-sm text-soft mt-1 leading-snug">Free. Opens from your home screen, full-screen.</p>
          ) : (
            <p className="text-sm text-white mt-1 leading-snug">
              Tap Share <ShareIcon size={16} className="inline -mt-1" />, then <b>Add to Home Screen</b>.
            </p>
          )}
        </div>
      </div>
      <div className="flex gap-2.5 mt-3">
        <button type="button" onClick={notNow} className="btn-ghost flex-1 h-11 py-0 px-3 text-[15px]">
          Not now
        </button>
        {kind === 'android' ? (
          <button type="button" onClick={async () => { await promptInstall(); rerender(n => n + 1); }} className="btn-gold flex-1 h-11 py-0 px-3 text-[15px]">
            Install
          </button>
        ) : (
          <Link to="/app" className="btn-gold flex-1 h-11 py-0 px-3 text-[15px]">Show me how</Link>
        )}
      </div>
    </section>
  );
}
