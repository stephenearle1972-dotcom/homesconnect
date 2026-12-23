// "Get the HomesConnect app" (/app). The link for WhatsApp messages, the bot
// and ads. One goal: from the link to the home screen in the fewest steps.
// Copied from CarsConnect's src/pages/GetAppPage.tsx (itself from the town
// apps), in HomesConnect's colours. Phones get the steps for their own
// browser; computers get a QR code to scan with a phone.
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Seo from '../lib/seo';
import { WA_LINK } from '../lib/constants';
import { detectDevice, type Device } from '../lib/installDevice';
import { addManifestLink, canPromptInstall, isStandalone, onInstallChange, promptInstall } from '../lib/pwa';
import { PlusSquare, ShareIcon } from '../components/app/icons';

const SHORT_URL = 'homesconnect.co.za/app';

const Dots = () => <span className="text-[22px] font-bold text-white">⋯</span>;
const Kebab = () => <span className="text-[24px] font-bold text-white">⋮</span>;

function Step({ n, art, children }: { n: number; art: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3.5 py-3.5 border-b border-border-soft">
      <span aria-hidden="true" className="flex-none w-7 h-7 rounded-full bg-gold text-bg-dark text-sm font-bold flex items-center justify-center">{n}</span>
      <span className="flex-1 text-base leading-snug text-white">{children}</span>
      <span aria-hidden="true" className="flex-none min-w-12 h-12 px-2.5 rounded-xl bg-white/5 border border-border-soft flex items-center justify-center">{art}</span>
    </li>
  );
}
const Steps = ({ children }: { children: ReactNode }) => <ol className="list-none m-0 p-0 border-t border-border-soft">{children}</ol>;
const Note = ({ children }: { children: ReactNode }) => <p className="m-0 text-sm leading-relaxed text-soft">{children}</p>;
const Heading = ({ children }: { children: ReactNode }) => <h2 className="m-0 font-display text-2xl text-white">{children}</h2>;
const Box = ({ children }: { children: ReactNode }) => <div className="rounded-2xl border border-border-soft bg-bg-card p-4 flex flex-col gap-2">{children}</div>;
const PRIMARY = 'btn-gold w-full h-[60px] py-0 text-lg';
const SECONDARY = 'btn-ghost w-full h-12 py-0 text-[15px]';

function AndroidInstall() {
  const [, rerender] = useState(0);
  const [waited, setWaited] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const off = onInstallChange(() => rerender(n => n + 1));
    const onInstalled = () => setDone(true);
    window.addEventListener('appinstalled', onInstalled);
    // Chrome only offers installing a moment after the page loads.
    const t = window.setTimeout(() => setWaited(true), 3000);
    return () => { off(); window.removeEventListener('appinstalled', onInstalled); window.clearTimeout(t); };
  }, []);

  if (done) {
    return (
      <Box>
        <Heading>You've got the app ✓</Heading>
        <Note>Look for the green house on your home screen.</Note>
      </Box>
    );
  }
  if (canPromptInstall()) {
    return (
      <>
        <button type="button" className={PRIMARY} onClick={async () => { await promptInstall(); setWaited(true); rerender(n => n + 1); }}>
          Install app
        </button>
        <Note>Free, and it takes almost no space. Your phone asks once more: tap Install.</Note>
      </>
    );
  }
  if (!waited) return <div role="status" className={`${SECONDARY} h-[60px]`}>Getting ready…</div>;
  return (
    <>
      <Heading>Add it in 2 steps</Heading>
      <Steps>
        <Step n={1} art={<Kebab />}>Open your browser's menu, <b>⋮</b> or <b>☰</b>, at the top or bottom of the screen</Step>
        <Step n={2} art={<PlusSquare />}>Tap <b>Install app</b> or <b>Add to Home screen</b></Step>
      </Steps>
      <Note>Can't see it? You may already have the app: look for the green house on your home screen.</Note>
    </>
  );
}

function IosInstall({ d }: { d: Device }) {
  const safari = d.kind === 'ios-safari';
  let first: ReactNode;
  let art: ReactNode = <ShareIcon size={26} />;
  if (d.tablet) {
    first = <>Tap <b>Share</b> <ShareIcon /> at the top right</>;
  } else if (safari && d.newSafari) {
    first = <>Tap <b>⋯</b> at the bottom right, then <b>Share</b> <ShareIcon /></>; art = <Dots />;
  } else if (safari) {
    first = <>Tap <b>Share</b> <ShareIcon /> at the bottom of the screen</>;
  } else if (d.browser === 'chrome') {
    first = <>Tap <b>Share</b> <ShareIcon /> at the top right, next to the address</>;
  } else {
    first = <>Open the menu, <b>☰</b> or <b>⋯</b>, at the bottom, then tap <b>Share</b> <ShareIcon /></>;
  }
  return (
    <>
      <Heading>Add it in 3 steps</Heading>
      <Steps>
        <Step n={1} art={art}>{first}</Step>
        <Step n={2} art={<PlusSquare />}>Scroll down and tap <b>Add to Home Screen</b></Step>
        <Step n={3} art={<b className="text-[#3B9EFF] text-base">Add</b>}>Tap <b>Add</b> at the top right</Step>
      </Steps>
      <Note>
        {safari && d.newSafari
          ? <>If you see Share <ShareIcon size={17} /> straight away, tap that. No "Add to Home Screen"? Tap "View more" first.</>
          : <>Can't see Share? Scroll up a little to bring the browser's buttons back.</>}
      </Note>
    </>
  );
}

function OpenInBrowser({ d }: { d: Device }) {
  const [copied, setCopied] = useState(false);
  const ios = d.kind === 'in-app-ios';
  const target = ios ? 'Safari' : 'Chrome';
  const here = `${window.location.host}/app`; // this site, so it also works on a preview
  const copy = async () => {
    try { await navigator.clipboard.writeText(`https://${here}`); setCopied(true); } catch { /* the address is on screen to type */ }
  };
  return (
    <>
      <Heading>First, open this page in {target}</Heading>
      <Note>{d.app ? `${d.app}'s built-in browser` : 'This browser'} can't install apps.</Note>
      {!ios && (
        <a className={PRIMARY} href={`intent://${here}#Intent;scheme=https;package=com.android.chrome;end`}>Open in Chrome</a>
      )}
      <Steps>
        <Step n={1} art={ios ? <Dots /> : <Kebab />}>
          {ios ? <>Tap <b>⋯</b> or the compass button, at the top or bottom of the screen</> : <>Or tap <b>⋮</b> at the top right</>}
        </Step>
        <Step n={2} art={<b className="text-[13px] text-white">{target}</b>}>Tap <b>Open in {target}</b> or <b>Open in browser</b></Step>
      </Steps>
      <button type="button" className={SECONDARY} onClick={copy}>{copied ? 'Copied ✓' : 'Copy the link instead'}</button>
      <Note>Then paste it into {target}: <b className="text-white">{here}</b></Note>
    </>
  );
}

function Desktop() {
  const [, rerender] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    // Lets Chrome on a computer offer to install too; only on this page.
    addManifestLink();
    const off = onInstallChange(() => rerender(n => n + 1));
    const onInstalled = () => setDone(true);
    window.addEventListener('appinstalled', onInstalled);
    return () => { off(); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  return (
    <>
      <div className="flex flex-col items-center gap-3.5 text-center">
        {/* QR code for https://homesconnect.co.za/app (scripts/generate-qr.cjs) */}
        <img src="/app/app-qr.svg" alt={`QR code for ${SHORT_URL}`} width={220} height={220} data-testid="app-qr" className="w-[220px] h-[220px] bg-white rounded-2xl p-3" />
        <Heading>Scan with your phone's camera to get the app</Heading>
        <Note>Or type <b className="text-white">{SHORT_URL}</b> on your phone.</Note>
      </div>
      {done ? (
        <Box><Heading>Installed on this computer ✓</Heading></Box>
      ) : canPromptInstall() && (
        <button type="button" className={SECONDARY} onClick={async () => { await promptInstall(); rerender(n => n + 1); }}>
          Install on this computer
        </button>
      )}
    </>
  );
}

export default function GetAppPage() {
  const d = detectDevice(navigator.userAgent || '', { standalone: isStandalone(), touchPoints: navigator.maxTouchPoints });
  const installed = d.kind === 'installed';
  return (
    <div className="max-w-[440px] mx-auto px-5 pt-6 pb-10 flex flex-col gap-[18px]">
      <Seo
        title="Get the HomesConnect app | Property on your phone"
        description="Save the free HomesConnect app to your phone: homes to buy or rent in South Africa, one tap from your home screen. No app store, no sign-up."
        path="/app"
      />
      <div className="flex items-center gap-4">
        <img src="/app/icon-192.png" alt="" width={76} height={76} className="w-[76px] h-[76px] rounded-[18px] flex-none" />
        <div>
          <h1 className="m-0 font-display text-3xl leading-tight text-white">Get the HomesConnect app</h1>
          <p className="m-0 mt-1 text-[15px] leading-snug text-soft">Homes to buy or rent, one tap from your home screen.</p>
        </div>
      </div>

      <ul className="m-0 p-0 list-none flex flex-col gap-1.5 text-[15px] leading-snug text-soft">
        <li>✓ Browse homes to buy or rent, always up to date</li>
        <li>✓ Chat to the seller or agent on WhatsApp</li>
        <li>✓ Work out bond repayments before you phone</li>
        <li>✓ Free. No app store, no sign-up, takes almost no space</li>
      </ul>

      {installed && (
        <>
          <Box><Heading>You've got the app ✓</Heading></Box>
          <Link to="/" className={PRIMARY}>Go to Home</Link>
        </>
      )}
      {d.kind === 'android' && <AndroidInstall />}
      {(d.kind === 'ios-safari' || d.kind === 'ios-browser') && <IosInstall d={d} />}
      {(d.kind === 'in-app-ios' || d.kind === 'in-app-android') && <OpenInBrowser d={d} />}
      {d.kind === 'desktop' && <Desktop />}

      <div className="rounded-2xl bg-bg-card border border-border-soft p-4 flex flex-col gap-3 mt-1.5">
        <p className="m-0 text-[15px] leading-relaxed text-white">
          {installed ? 'You can also ask us on WhatsApp.' : 'No space for an app? Everything also works in your browser, or on WhatsApp.'}
        </p>
        <a href={WA_LINK} target="_blank" rel="noreferrer" className="btn-wa w-full h-12 py-0">Chat on WhatsApp</a>
        {!installed && <Link to="/" className="min-h-11 flex items-center justify-center text-[15px] font-semibold text-gold-bright">Carry on in the browser</Link>}
      </div>
    </div>
  );
}
