// Homes (phone app's list, /listings): search box, Filters button (a bottom
// sheet), sort, and full-width home cards. Filters live in the address, so a
// filtered list can be shared and Back comes back to it. Same rules as the
// website's Listings page. Shows 20 at a time.
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Seo from '../../lib/seo';
import { WA_LINK } from '../../lib/constants';
import { track } from '../../lib/track';
import { useAllHomes } from '../data';
import { towns, useArea } from '../area';
import { applyFilters, filterCount, filtersFromQuery, filtersToQuery, PRICE_STEPS, propertyTypes, randShort, type HomeFilters, type Sort } from '../filters';
import { BigCardSkeleton, BigHomeCard } from '../HomeCards';
import Sheet from '../Sheet';
import { CloseIcon, FilterIcon, SearchIcon, TickIcon } from '../icons';

const BATCH = 20;

export default function HomesScreen() {
  const { homes, loading } = useAllHomes();
  const [params, setParams] = useSearchParams();
  const [area] = useArea();
  const f = useMemo(() => filtersFromQuery(params), [params]);
  // The area chosen on Home applies when the address names no town.
  const known = useMemo(() => towns(homes), [homes]);
  const effective: HomeFilters = useMemo(
    () => (f.town || !area || !known.some(t => t.name === area) || params.has('all') ? f : { ...f, town: area }),
    [f, area, known, params],
  );
  const list = useMemo(() => applyFilters(homes, effective), [homes, effective]);
  const [visible, setVisible] = useState(BATCH);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(f.q ?? '');

  useEffect(() => setVisible(BATCH), [params]);
  useEffect(() => setQ(f.q ?? ''), [f.q]);

  // Same as the website: log the search once it settles (2+ letters).
  useEffect(() => {
    const term = (f.q || '').trim();
    if (term.length < 2) return;
    const t = setTimeout(() => track({ event_type: 'web_search', query_text: term }), 700);
    return () => clearTimeout(t);
  }, [f.q]);

  const apply = (next: HomeFilters) => setParams(new URLSearchParams(filtersToQuery(next).slice(1) + (next.town ? '' : area ? (filtersToQuery(next) ? '&all=1' : 'all=1') : '')), { replace: false });
  const n = filterCount(effective);

  return (
    <div>
      <Seo
        title="Property Listings — Houses & Apartments for Sale and Rent | HomesConnect"
        description="Browse HomesConnect property listings across South Africa. Filter homes for sale or to rent by province, city, price and bedrooms — then enquire on WhatsApp."
        path="/listings"
      />
      <header className="hc-top sticky top-0 z-30 bg-[#0d1b12]/95 backdrop-blur px-4 pb-3 border-b border-white/10 flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <h1 className="font-display text-[30px] leading-tight text-white">Homes</h1>
          <label className="flex items-center gap-1.5 text-[13px] text-white/60">
            <span className="sr-only">Sort</span>
            <select
              value={effective.sort ?? 'newest'}
              onChange={e => apply({ ...effective, sort: e.target.value as Sort })}
              className="h-11 rounded-full bg-white/[0.06] border border-white/10 px-3 text-[13px] font-semibold text-white"
            >
              <option style={{ background: '#0d1b12' }} value="newest">Newest</option>
              <option style={{ background: '#0d1b12' }} value="price_asc">Price: low to high</option>
              <option style={{ background: '#0d1b12' }} value="price_desc">Price: high to low</option>
            </select>
          </label>
        </div>
        <div className="flex gap-2">
          <form className="flex-1 min-w-0" onSubmit={e => { e.preventDefault(); apply({ ...effective, q: q.trim() || undefined }); (document.activeElement as HTMLElement | null)?.blur(); }}>
            <label className="h-12 rounded-full bg-white/[0.06] border border-white/10 flex items-center gap-2 px-4">
              <SearchIcon size={18} color="rgba(255,255,255,0.6)" />
              <span className="sr-only">Search homes</span>
              <input
                type="search"
                value={q}
                onChange={e => setQ(e.target.value)}
                onBlur={() => { if ((q.trim() || undefined) !== f.q) apply({ ...effective, q: q.trim() || undefined }); }}
                placeholder="Suburb, town or keyword"
                enterKeyHint="search"
                className="flex-1 min-w-0 bg-transparent text-[15px] text-white outline-none placeholder:text-white/45"
              />
            </label>
          </form>
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="h-12 px-4 rounded-full bg-[#C6922A] text-[#0d1b12] flex items-center gap-1.5 text-sm font-bold flex-none">
            <FilterIcon size={17} color="#0d1b12" /> Filters{n ? ` (${n})` : ''}
          </button>
        </div>
        {n > 0 && (
          <div className="hc-row gap-2 -mx-4 px-4" aria-label="Filters on">
            {chips(effective).map(([label, without]) => (
              <button key={label} type="button" onClick={() => apply(without)} className="flex-none h-9 pl-3 pr-2 rounded-full bg-white/[0.08] text-[13px] font-semibold flex items-center gap-1">
                {label} <CloseIcon size={14} />
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="px-4 pt-3 flex flex-col gap-6">
        <p className="text-[13px] text-white/60" aria-live="polite">
          {loading ? 'Loading homes…' : `${list.length} ${list.length === 1 ? 'home' : 'homes'}`}
        </p>
        {loading
          ? [0, 1, 2].map(i => <BigCardSkeleton key={i} />)
          : list.slice(0, visible).map((l, i) => <BigHomeCard key={l.id} l={l} eager={i < 2} />)}
        {!loading && list.length > visible && (
          <button type="button" onClick={() => setVisible(v => v + BATCH)} className="btn-ghost h-12 py-0">Show more ({list.length - visible} more)</button>
        )}
        {!loading && !list.length && (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center flex flex-col gap-3">
            <p className="font-display text-xl text-white">No homes match that search</p>
            <p className="text-sm text-white/65">Try fewer filters, or ask the WhatsApp bot.</p>
            <a href={WA_LINK} target="_blank" rel="noreferrer" className="btn-wa h-12 py-0">Ask on WhatsApp</a>
          </div>
        )}
      </div>

      {open && <FilterSheet homes={homes} start={effective} onClose={() => setOpen(false)} onApply={next => { apply(next); setOpen(false); }} />}
    </div>
  );
}

function chips(f: HomeFilters): Array<[string, HomeFilters]> {
  const out: Array<[string, HomeFilters]> = [];
  if (f.type) out.push([f.type === 'rent' ? 'To rent' : 'For sale', { ...f, type: undefined }]);
  if (f.town) out.push([f.town, { ...f, town: undefined }]);
  if (f.ptype) out.push([f.ptype, { ...f, ptype: undefined }]);
  if (f.beds) out.push([`${f.beds}+ beds`, { ...f, beds: undefined }]);
  if (f.max) out.push([`Up to ${randShort(f.max)}`, { ...f, max: undefined }]);
  if (f.pool) out.push(['Pool', { ...f, pool: undefined }]);
  if (f.garden) out.push(['Garden', { ...f, garden: undefined }]);
  if (f.pets) out.push(['Pet friendly', { ...f, pets: undefined }]);
  return out;
}

function FilterSheet({ homes, start, onClose, onApply }: { homes: ReturnType<typeof useAllHomes>['homes']; start: HomeFilters; onClose: () => void; onApply: (f: HomeFilters) => void }) {
  const [d, setD] = useState<HomeFilters>(start);
  const count = useMemo(() => applyFilters(homes, d).length, [homes, d]);
  const types = useMemo(() => propertyTypes(homes), [homes]);
  const townList = useMemo(() => towns(homes), [homes]);
  const hasRent = homes.some(l => l.type === 'rent');
  const maxPrice = homes.reduce((m, l) => Math.max(m, l.price || 0), 0);
  const steps = PRICE_STEPS.filter(s => s < maxPrice);
  const has = (k: 'pool' | 'garden' | 'petFriendly') => homes.some(l => l[k]);

  const Choice = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button type="button" aria-pressed={on} onClick={onClick} className={`min-h-11 px-3.5 rounded-full text-[14px] font-semibold border ${on ? 'bg-[#E8B73E] text-[#0d1b12] border-[#E8B73E]' : 'bg-white/[0.05] border-white/10 text-white'}`}>
      {children}
    </button>
  );
  const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <fieldset className="py-3 border-b border-white/10">
      <legend className="text-[13px] font-bold text-white/60 mb-2">{title}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );

  return (
    <Sheet
      title="Filters"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={() => setD({ sort: d.sort, q: d.q })} className="btn-ghost h-12 py-0 px-4">Clear all</button>
          <button type="button" onClick={() => onApply(d)} className="btn-gold flex-1 h-12 py-0">Show {count} {count === 1 ? 'home' : 'homes'}</button>
        </div>
      }
    >
      {hasRent && (
        <Group title="Buy or rent">
          <Choice on={!d.type} onClick={() => setD({ ...d, type: undefined })}>Both</Choice>
          <Choice on={d.type === 'sale'} onClick={() => setD({ ...d, type: 'sale' })}>For sale</Choice>
          <Choice on={d.type === 'rent'} onClick={() => setD({ ...d, type: 'rent' })}>To rent</Choice>
        </Group>
      )}
      <Group title="Type of property">
        <Choice on={!d.ptype} onClick={() => setD({ ...d, ptype: undefined })}>Any</Choice>
        {types.map(t => <Choice key={t.name} on={d.ptype === t.name} onClick={() => setD({ ...d, ptype: t.name })}>{t.name}</Choice>)}
      </Group>
      <Group title="Bedrooms">
        <Choice on={!d.beds} onClick={() => setD({ ...d, beds: undefined })}>Any</Choice>
        {[1, 2, 3, 4, 5].map(b => <Choice key={b} on={d.beds === b} onClick={() => setD({ ...d, beds: b })}>{b}+</Choice>)}
      </Group>
      <Group title="Highest price">
        <Choice on={!d.max} onClick={() => setD({ ...d, max: undefined })}>Any</Choice>
        {steps.map(s => <Choice key={s} on={d.max === s} onClick={() => setD({ ...d, max: s })}>{randShort(s)}</Choice>)}
      </Group>
      {(has('pool') || has('garden') || has('petFriendly')) && (
        <Group title="Must have">
          {has('pool') && <Choice on={!!d.pool} onClick={() => setD({ ...d, pool: d.pool ? undefined : true })}>Pool</Choice>}
          {has('garden') && <Choice on={!!d.garden} onClick={() => setD({ ...d, garden: d.garden ? undefined : true })}>Garden</Choice>}
          {has('petFriendly') && <Choice on={!!d.pets} onClick={() => setD({ ...d, pets: d.pets ? undefined : true })}>Pet friendly</Choice>}
        </Group>
      )}
      <fieldset className="py-3">
        <legend className="text-[13px] font-bold text-white/60 mb-2">Area</legend>
        <ul className="flex flex-col">
          {[{ name: '', count: homes.length, province: '' }, ...townList].map(t => {
            const on = (d.town ?? '') === t.name;
            return (
              <li key={t.name || 'all'}>
                <button type="button" aria-pressed={on} onClick={() => setD({ ...d, town: t.name || undefined })} className="w-full min-h-12 flex items-center justify-between gap-3 py-2 border-b border-white/10 text-left">
                  <span>
                    <span className="block text-[15px] font-semibold text-white">{t.name || 'All areas'}</span>
                    <span className="block text-[13px] text-white/60">{t.count} {t.count === 1 ? 'home' : 'homes'}</span>
                  </span>
                  {on && <span className="w-6 h-6 rounded-[7px] bg-[#E8B73E] flex items-center justify-center"><TickIcon size={14} /></span>}
                </button>
              </li>
            );
          })}
        </ul>
      </fieldset>
    </Sheet>
  );
}
