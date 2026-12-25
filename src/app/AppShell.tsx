// The phone app frame (same structure as CarsConnect's src/app/AppShell.tsx):
// a bottom tab bar (Home · Homes · Calculate · Saved · Ask) on the main
// screens and on the website's own pages, a slim header with Back on the
// website's other pages (list a property, conveyancers, agents, legal...),
// and nothing on a home's page (it has its own Back and a pinned WhatsApp
// button). Shown at phone width and in the installed app; computers keep the
// website exactly as it is.
import { Suspense, useEffect, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import './app.css';
import { isStandalone } from '../lib/pwa';
import { PhoneIcon } from '../components/app/icons';
import { BackIcon, CalcIcon, HeartIcon, HomeIcon, HomesIcon, SparkIcon } from './icons';

export type TabId = 'home' | 'homes' | 'calculate' | 'saved' | 'ask';

export function tabForPath(pathname: string): TabId | null {
  if (pathname === '/') return 'home';
  if (pathname === '/listings') return 'homes';
  if (pathname === '/calculators' || pathname.startsWith('/calculators/')) return 'calculate';
  if (pathname === '/saved') return 'saved';
  if (pathname === '/ask' || pathname === '/search') return 'ask';
  return null;
}

const TABS: Array<{ id: TabId; to: string; label: string; Icon: typeof HomeIcon }> = [
  { id: 'home', to: '/', label: 'Home', Icon: HomeIcon },
  { id: 'homes', to: '/listings', label: 'Homes', Icon: HomesIcon },
  { id: 'calculate', to: '/calculators/bond-repayment', label: 'Calculate', Icon: CalcIcon },
  { id: 'saved', to: '/saved', label: 'Saved', Icon: HeartIcon },
  { id: 'ask', to: '/ask', label: 'Ask', Icon: SparkIcon },
];

function TabBar({ active }: { active: TabId | null }) {
  return (
    <nav aria-label="Main" className="hc-tabbar fixed bottom-0 inset-x-0 z-40 bg-[#0d1b12]/95 backdrop-blur border-t border-white/10 grid grid-cols-5 px-1.5 pt-1.5">
      {TABS.map(({ id, to, label, Icon }) => {
        const on = id === active;
        return (
          <NavLink key={id} to={to} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center justify-center gap-[3px] min-h-12 text-[11px] ${on ? 'font-bold text-[#E8B73E]' : 'font-medium text-white/60'}`}>
            <Icon size={23} active={on} color={on ? '#E8B73E' : 'rgba(255,255,255,0.6)'} />
            {label}
          </NavLink>
        );
      })}
    </nav>
  );
}

export function AppLogo() {
  return (
    <Link to="/" className="flex items-center gap-2 min-h-11 min-w-0" aria-label="HomesConnect home">
      <img src="/app/icon-192.png" alt="" width={30} height={30} className="w-[30px] h-[30px] rounded-[9px] flex-none" />
      <span className="font-display text-[21px] tracking-tight whitespace-nowrap"><span className="text-white">Homes</span><span className="text-[#22A88F]">Connect</span></span>
    </Link>
  );
}

/** "Get app" in the app's headers. Hidden when opened from the home-screen icon. */
export function GetAppButton() {
  if (isStandalone()) return null;
  return (
    <Link to="/app" data-testid="get-app-button" aria-label="Get the app" className="flex-none flex items-center gap-1 h-11 px-3 rounded-full bg-[#C6922A] text-[#0d1b12] text-[13px] font-bold whitespace-nowrap">
      <PhoneIcon />
      <span className="max-[409px]:hidden">Get app</span>
      <span className="min-[410px]:hidden">App</span>
    </Link>
  );
}

/** Back that stays inside the app: history if we came from inside, else a sensible page. */
export function useAppBack(fallback: string) {
  const navigate = useNavigate();
  const location = useLocation();
  return () => {
    if (location.key !== 'default' && window.history.length > 1) navigate(-1);
    else navigate(fallback);
  };
}

function SecondaryHeader() {
  const back = useAppBack('/');
  const { pathname } = useLocation();
  return (
    <header className="hc-top sticky top-0 z-30 bg-[#0d1b12]/95 backdrop-blur border-b border-white/10 px-2 pb-1.5 flex items-center gap-1">
      <button type="button" onClick={back} aria-label="Back" className="w-11 h-11 flex items-center justify-center rounded-full flex-none"><BackIcon size={20} /></button>
      <AppLogo />
      {pathname !== '/app' && <span className="ml-auto pr-2"><GetAppButton /></span>}
    </header>
  );
}

/** A tab screen's own header: big title, optional right-hand button. */
export function ScreenHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <header className="hc-top sticky top-0 z-30 bg-[#0d1b12]/95 backdrop-blur px-4 pb-3 border-b border-white/10 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[30px] leading-tight text-white">{title}</h1>
        {sub && <p className="text-[13px] text-white/60 mt-0.5">{sub}</p>}
      </div>
      {right}
    </header>
  );
}

export function ScreenSkeleton() {
  return (
    <div className="px-4 pt-6 space-y-4" aria-busy="true" aria-label="Loading">
      <div className="hc-skel h-7 w-32 rounded" />
      <div className="hc-skel h-12 rounded-full" />
      <div className="hc-skel h-[196px] rounded-[18px]" />
      <div className="hc-skel h-4 w-3/4 rounded" />
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navType = useNavigationType();
  const tab = tabForPath(pathname);
  const isHomePage = pathname.startsWith('/listing/');
  // The website's own pages inside the frame: the calculators keep the tab
  // bar but need the site's spacing; other pages get the Back header.
  const websitePage = !isHomePage && (tab === null || tab === 'calculate');

  // New screen starts at the top; Back keeps the browser's own scroll spot.
  useEffect(() => {
    if (navType !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navType]);

  return (
    <div className="hc-app">
      {!isHomePage && (tab === null || tab === 'calculate') && <SecondaryHeader />}
      <main
        key={tab ?? pathname}
        className={`${isHomePage ? 'hc-screen-slide' : 'hc-screen'} ${websitePage ? 'hc-website-page' : ''}`}
        style={{ paddingBottom: isHomePage ? 0 : 'calc(72px + env(safe-area-inset-bottom))' }}
      >
        <Suspense fallback={<ScreenSkeleton />}>{children}</Suspense>
      </main>
      {!isHomePage && <TabBar active={tab} />}
    </div>
  );
}
