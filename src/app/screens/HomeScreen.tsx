// Home (phone app): logo, Get app, area chip, the Ask search bar, the
// WhatsApp bot, the install banner, property-type tiles, Newest homes, the
// bond calculator card, homes under R1.5m, About HomesConnect (the desktop
// home page's own words, for Google and the curious), and links to the rest
// of the site. Same layout as CarsConnect's Home screen.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import Seo from '../../lib/seo';
import { WA_DISPLAY, WA_LINK } from '../../lib/constants';
import InstallBanner from '../../components/app/InstallBanner';
import { useAllHomes } from '../data';
import { inArea, useArea } from '../area';
import { applyFilters, propertyTypes } from '../filters';
import { AppLogo, GetAppButton } from '../AppShell';
import AreaChip from '../AreaChip';
import { RowHomeCard, RowSkeleton, WideCardSkeleton, WideHomeCard } from '../HomeCards';
import { ArrowRight, ChatIcon, ChevronDown, SearchIcon, TYPE_PATHS } from '../icons';

const UNDER = 1_500_000;

const MORE_LINKS: Array<[string, string]> = [
  ['/list-property', 'List your property'],
  ['/conveyancers', 'Conveyancers'],
  ['/search', 'AI property search'],
  ['/app', 'Get the app'],
  ['/faq', 'FAQ'],
  ['/terms', 'Terms'],
  ['/privacy', 'Privacy'],
  ['/disclaimer', 'Disclaimer'],
  ['/cookies', 'Cookies'],
];

export default function HomeScreen() {
  const { homes, loading } = useAllHomes();
  const [area] = useArea();
  const here = useMemo(() => inArea(homes, area), [homes, area]);
  const areaName = here !== homes ? area : '';
  const newest = useMemo(() => applyFilters(here, {}).slice(0, 10), [here]);
  const under = useMemo(() => applyFilters(here, { max: UNDER }).filter(l => l.price > 0), [here]);
  const types = useMemo(() => propertyTypes(homes).slice(0, 6), [homes]);
  const hasRent = homes.some(l => l.type === 'rent');
  const areaQ = areaName ? `&town=${encodeURIComponent(areaName)}` : '';

  return (
    <div>
      <Seo
        title="HomesConnect — Buy, Rent and Sell Property on WhatsApp | South Africa"
        description="South Africa's WhatsApp-powered property search. Browse homes to buy or rent, list your own property, and connect with sellers directly on WhatsApp."
        path="/"
      />

      <header className="hc-top px-4 pb-3 flex flex-col gap-3 border-b border-white/10">
        <div className="flex items-center justify-between gap-2">
          <AppLogo />
          <div className="flex items-center gap-1.5 min-w-0">
            <GetAppButton />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/ask" className="flex-1 min-w-0 h-12 rounded-full bg-white/[0.06] border border-white/10 flex items-center gap-2.5 px-[18px] text-[15px] text-white/60">
            <SearchIcon size={19} color="rgba(255,255,255,0.6)" />
            <span className="truncate">3 bed house under R2.5m{areaName ? ` in ${areaName}` : ''}…</span>
          </Link>
          <AreaChip homes={homes} />
        </div>
        <a href={WA_LINK} target="_blank" rel="noreferrer" className="rounded-[18px] bg-[#1A6B5C]/30 border border-[#22A88F]/30 px-4 py-3 flex items-center gap-3">
          <span className="w-10 h-10 flex-none rounded-full bg-[#25D366] flex items-center justify-center"><ChatIcon size={19} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold text-white">Ask our WhatsApp bot</span>
            <span className="block text-[13px] text-white/65">Tell it what you want. {WA_DISPLAY}</span>
          </span>
          <ArrowRight size={17} />
        </a>
      </header>

      <h1 className="sr-only">Find Your Next Home via WhatsApp.</h1>

      <InstallBanner />

      <div className="flex flex-col gap-[26px] pt-4 pb-7">
        <nav aria-label="Property types" className="hc-row gap-3.5 px-4">
          {hasRent && (
            <>
              <Tile to={`/listings?type=sale${areaQ}`} label="For sale" first />
              <Tile to={`/listings?type=rent${areaQ}`} label="To rent" />
            </>
          )}
          {types.map((t, i) => (
            <Tile key={t.name} to={`/listings?ptype=${encodeURIComponent(t.name)}${areaQ}`} label={t.name} path={TYPE_PATHS[t.name.toLowerCase()] ?? TYPE_PATHS.house} first={!hasRent && i === 0} />
          ))}
          <span className="flex-none w-1" aria-hidden="true" />
        </nav>

        <section aria-labelledby="newest-h" className="flex flex-col gap-3">
          <div className="px-4 flex items-center justify-between">
            <div>
              <h2 id="newest-h" className="font-display text-[24px] text-white">Newest homes</h2>
              <p className="text-[13px] text-white/60 mt-0.5">Latest listings first{areaName ? ` in ${areaName}` : ''}</p>
            </div>
            <Link to={`/listings${areaName ? `?town=${encodeURIComponent(areaName)}` : ''}`} aria-label="See all homes" className="w-11 h-11 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center">
              <ArrowRight size={18} />
            </Link>
          </div>
          <div className="hc-row gap-3 px-4">
            {loading ? [0, 1, 2].map(i => <WideCardSkeleton key={i} />) : newest.map((l, i) => <WideHomeCard key={l.id} l={l} eager={i < 2} />)}
            {!loading && !newest.length && <p className="text-[15px] text-white/60 py-6">No homes listed here right now.</p>}
            <span className="flex-none w-1" aria-hidden="true" />
          </div>
        </section>

        <div className="px-4">
          <Link to="/calculators/bond-repayment" className="rounded-[20px] bg-gradient-to-br from-[#1A6B5C] to-[#13493f] p-5 flex flex-col gap-2.5">
            <span className="self-start h-[26px] px-2.5 rounded-full bg-[#E8B73E] text-[#0d1b12] flex items-center text-[12px] font-bold">Calculators</span>
            <span className="font-display text-[24px] leading-tight text-white">What will the bond cost a month?</span>
            <span className="text-sm leading-relaxed text-white/80">Bond repayments, what you can afford and the cost of buying, worked out before you phone.</span>
            <span className="flex items-center gap-1.5 text-[15px] font-semibold mt-1 text-white">Work it out <ArrowRight size={16} /></span>
          </Link>
        </div>

        {(loading || under.length > 0) && (
          <section aria-labelledby="under-h" className="flex flex-col gap-1 px-4">
            <div className="flex items-center justify-between mb-2">
              <h2 id="under-h" className="font-display text-[24px] text-white">Under R1.5m</h2>
              {under.length > 4 && (
                <Link to={`/listings?max=${UNDER}${areaQ}`} className="text-sm font-semibold text-[#E8B73E] min-h-11 flex items-center">See all {under.length}</Link>
              )}
            </div>
            {loading ? [0, 1, 2].map(i => <RowSkeleton key={i} />) : under.slice(0, 4).map(l => <RowHomeCard key={l.id} l={l} />)}
          </section>
        )}

        <AboutHomesConnect />

        <nav aria-label="More from HomesConnect" className="px-4">
          <h2 className="text-[13px] font-bold text-white/60 mb-1">More</h2>
          <ul className="flex flex-wrap gap-x-4">
            {MORE_LINKS.map(([to, label]) => (
              <li key={to}><Link to={to} className="text-sm font-semibold text-white min-h-11 inline-flex items-center">{label}</Link></li>
            ))}
          </ul>
          <p className="text-[12px] text-white/50 mt-2">© HomesConnect</p>
        </nav>
      </div>
    </div>
  );
}

function Tile({ to, label, path, first }: { to: string; label: string; path?: string; first?: boolean }) {
  return (
    <Link to={to} className="flex-none w-[72px] flex flex-col items-center gap-1.5 text-[12px] font-semibold text-center text-white leading-tight">
      <span className={`w-[60px] h-[60px] rounded-[18px] flex items-center justify-center ${first ? 'bg-[#C6922A]' : 'bg-white/[0.06] border border-white/10'}`} aria-hidden="true">
        {path ? (
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={first ? '#0d1b12' : '#fff'} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
        ) : (
          <span className={`text-[13px] font-bold ${first ? 'text-[#0d1b12]' : 'text-white'}`}>R</span>
        )}
      </span>
      {label}
    </Link>
  );
}

// The desktop home page's text (src/pages/HomePage.tsx), folded. Always in the
// page for Google — <details> only hides it visually.
function AboutHomesConnect() {
  const how = [
    ['List your property', 'Add your property details, photos and price — or have a HomesConnect licensee set it up for you.'],
    ['It goes live across the network', 'Published on the HomesConnect website and the WhatsApp bot within 48 hours.'],
    ['Buyers find it via WhatsApp search', 'Natural-language queries like "3 bed in Durban under R2.5M" return instant results.'],
    ['You get the enquiry direct', 'An instant WhatsApp notification with the buyer’s details — no missed opportunities.'],
  ];
  return (
    <section aria-labelledby="about-h" className="px-4">
      <details className="group rounded-[18px] border border-white/10 bg-white/[0.03] px-4">
        <summary className="min-h-12 flex items-center justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <h2 id="about-h" className="text-base font-semibold text-white">About HomesConnect</h2>
          <span className="transition-transform group-open:rotate-180" aria-hidden="true"><ChevronDown size={18} /></span>
        </summary>
        <div className="pb-4 text-sm leading-relaxed text-white/75">
          <p>South Africa's first WhatsApp-powered property search. Buyers message, get instant results, and connect directly with the seller. No app. No login. No friction.</p>
          <h2 className="font-display text-lg text-white mt-5">From listing to lead in 4 steps</h2>
          <ol className="list-decimal pl-5">
            {how.map(([t, d]) => <li key={t} className="mt-2"><h3 className="font-semibold text-white">{t}</h3><p>{d}</p></li>)}
          </ol>
          <h2 className="font-display text-lg text-white mt-5">Flat fee. No commission.</h2>
          <p>Pay a simple flat monthly fee — no agent, no commission, ever. List from R99/month on the website and the WhatsApp bot.</p>
          <Link to="/list-property" className="font-semibold text-[#E8B73E] underline min-h-11 inline-flex items-center">List your property</Link>
        </div>
      </details>
    </section>
  );
}
