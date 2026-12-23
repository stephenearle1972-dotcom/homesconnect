// A home's page in the phone app (/listing/:id), in the shape of CarsConnect's
// Car page: photos, Back / Save / Share, price, key facts, a bond estimate
// from the website's own calculator, the description, the agent or seller,
// Make an Offer where the website allows it, a report link, and ONE pinned
// button: "Enquire on WhatsApp", through the same tracked link the website
// uses (/.netlify/functions/go). No tab bar on this screen.
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Seo, { listingJsonLd } from '../../lib/seo';
import type { Listing } from '../../lib/types';
import { loadListings } from '../../lib/loadListings';
import { maoAllowed } from '../../lib/constants';
import { toSlug } from '../../lib/slug';
import { formatRand } from '../../lib/format';
import { calcBondRepayment } from '../../lib/calculators';
import { BANK_MONTHLY_ADMIN_FEE, DEFAULT_TERM_YEARS, PRIME_RATE } from '../../config/propertyRates';
import { goUrl, track } from '../../lib/track';
import { peekHomes } from '../data';
import { typeName } from '../filters';
import { useAppBack } from '../AppShell';
import { useSaved } from '../saved';
import { HomePhoto, dealText, placeText, priceText } from '../HomeCards';
import { ArrowRight, BackIcon, ChatIcon, HeartIcon, ShareIcon } from '../icons';

const roundBtn = 'w-11 h-11 rounded-full bg-black/55 backdrop-blur flex items-center justify-center';

export default function HomeScreenDetail() {
  const { id } = useParams();
  // Show the copy we already have at once; the fresh load replaces it, so a
  // removed listing still turns into "no longer listed".
  const cached = useMemo(() => peekHomes()?.find(l => l.id === id) ?? null, [id]);
  const [fresh, setFresh] = useState<Listing | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadListings().then(all => { if (live) setFresh(all.find(l => l.id === id) || null); });
    return () => { live = false; };
  }, [id]);
  useEffect(() => { if (fresh?.id) track({ event_type: 'web_view', listing_ref: fresh.id }); }, [fresh?.id]);
  const back = useAppBack('/listings');

  const l = fresh === undefined ? cached : fresh;
  if (fresh === undefined && !l) return <DetailSkeleton onBack={back} />;
  if (!l) {
    return (
      <div className="hc-top px-6 pt-6 text-center flex flex-col items-center gap-4">
        <Seo title="Listing not found | HomesConnect" description="This property listing is no longer available. Browse current listings on HomesConnect." noindex />
        <div className="self-start"><button type="button" onClick={back} aria-label="Back" className={roundBtn}><BackIcon size={20} /></button></div>
        <h1 className="font-display text-3xl text-white mt-8">This home is no longer listed</h1>
        <p className="text-[15px] text-white/65">It may have sold or been removed.</p>
        <Link to="/listings" className="btn-gold h-12 py-0 px-6">See all homes</Link>
      </div>
    );
  }
  return <Detail l={l} onBack={back} />;
}

function Detail({ l, onBack }: { l: Listing; onBack: () => void }) {
  const saved = useSaved();
  const [toast, setToast] = useState('');
  const [shown, setShown] = useState(0);
  const isSaved = saved.has(l.id);
  const isPrivate = l.sellerType === 'private';
  const photos = [l.imageUrl, l.image2, l.image3].map(s => (s || '').trim()).filter(Boolean);
  const directNumber = l.whatsapp || l.agentPhone;
  const bond = l.type === 'sale' && l.price > 0 ? calcBondRepayment(l.price, Math.round(l.price * 0.1), PRIME_RATE, DEFAULT_TERM_YEARS) : null;

  const facts: Array<[string, string | null]> = [
    ['Bedrooms', l.bedrooms > 0 ? String(l.bedrooms) : null],
    ['Bathrooms', l.bathrooms > 0 ? String(l.bathrooms) : null],
    ['Garages', l.garage > 0 ? String(l.garage) : null],
    ['Size', l.sizeSqm > 0 ? `${l.sizeSqm.toLocaleString('en-ZA')} m²` : null],
    ['Type', typeName(l.propertyType) || null],
    ['Area', placeText(l) || null],
  ];
  const extras = [l.pool && 'Pool', l.garden && 'Garden', l.petFriendly && 'Pet friendly'].filter(Boolean) as string[];

  const metaDesc = ([`${l.bedrooms} bed`, `${l.bathrooms} bath`, l.propertyType].filter(Boolean).join(', ')
    + ` ${l.type === 'rent' ? 'to rent' : 'for sale'} in ${l.suburb || l.city}, ${l.province}. ${l.priceDisplay}. Enquire on WhatsApp via HomesConnect.`).slice(0, 160);

  const share = async () => {
    const url = `https://homesconnect.co.za/listing/${l.id}`;
    try {
      if (navigator.share) { await navigator.share({ title: l.title, url }); return; }
      await navigator.clipboard.writeText(url);
      setToast('Link copied');
    } catch { /* cancelled */ }
    window.setTimeout(() => setToast(''), 2000);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <Seo title={`${l.title} — ${l.priceDisplay} | HomesConnect`} description={metaDesc} path={`/listing/${l.id}`} image={l.imageUrl || undefined} type="article" jsonLd={listingJsonLd(l)} />

      <div className="flex-1 pb-[110px]">
        <div className="relative h-[280px]">
          {photos.length > 1 ? (
            <div className="hc-row h-full" aria-label="Photos" onScroll={e => { const el = e.currentTarget; setShown(Math.round(el.scrollLeft / el.clientWidth)); }}>
              {photos.map((p, i) => <HomePhoto key={p + i} l={l} src={p} width={900} eager={i === 0} className="flex-none w-full h-full" />)}
            </div>
          ) : (
            <HomePhoto l={l} width={900} eager className="h-full" iconSize={36} />
          )}
          <div className="hc-top absolute inset-x-4 top-0 flex justify-between">
            <button type="button" onClick={onBack} aria-label="Back" className={roundBtn}><BackIcon size={20} /></button>
            <div className="flex gap-2">
              <button type="button" onClick={() => saved.toggle(l.id)} aria-pressed={isSaved} aria-label={isSaved ? 'Remove from saved' : 'Save'} className={roundBtn}>
                <HeartIcon size={19} active={isSaved} color={isSaved ? '#E8B73E' : '#fff'} />
              </button>
              <button type="button" onClick={share} aria-label="Share" className={roundBtn}><ShareIcon size={19} /></button>
            </div>
          </div>
          {photos.length > 1 && (
            <span className="absolute right-4 bottom-[34px] h-[26px] px-2.5 rounded-full bg-black/70 text-white flex items-center text-[12px] font-bold">{shown + 1} / {photos.length}</span>
          )}
        </div>

        <div className="-mt-[22px] relative bg-[#0d1b12] rounded-t-3xl px-5 pt-[22px] pb-6 flex flex-col gap-[18px]">
          <div>
            <div className="flex flex-wrap gap-1.5 text-[12px] font-bold">
              <span className="h-6 px-2.5 rounded-full bg-white/[0.08] flex items-center">{dealText(l)}</span>
              {isPrivate && <span className="h-6 px-2.5 rounded-full bg-[#1A6B5C] flex items-center">Private seller</span>}
              {l.featured && <span className="h-6 px-2.5 rounded-full bg-[#C6922A] text-[#0d1b12] flex items-center">Featured</span>}
            </div>
            <h1 className="mt-2.5 font-display text-[28px] leading-[1.15] text-white">{l.title}</h1>
            <p className="mt-1 text-[14px] text-white/65">{[l.suburb, l.city, l.province].filter(Boolean).filter(c => c.toUpperCase() !== 'UNKNOWN').join(', ')}</p>
            <div className="font-display text-[30px] text-[#E8B73E] mt-2">{priceText(l)}</div>
          </div>

          <dl className="grid grid-cols-2 min-[400px]:grid-cols-3 gap-2">
            {facts.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="rounded-[14px] bg-white/[0.05] border border-white/[0.08] px-3 py-2.5 min-w-0">
                <dt className="text-[12px] text-white/55">{k}</dt>
                <dd className="text-sm font-semibold text-white mt-0.5 break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {extras.length > 0 && (
            <div className="flex flex-wrap gap-2 -mt-2">
              {extras.map(x => <span key={x} className="h-8 px-3 rounded-full bg-[#22A88F]/15 text-[#22A88F] text-[13px] font-semibold flex items-center">{x}</span>)}
            </div>
          )}

          {bond && (
            <Link to={`/calculators/bond-repayment?price=${l.price}`} className="rounded-[18px] border border-white/10 bg-white/[0.03] px-[18px] py-4 flex flex-col gap-1.5">
              <span className="text-[12px] font-bold tracking-[0.08em] text-white/55">BOND ESTIMATE</span>
              <span className="text-2xl font-bold text-white">About {formatRand(bond.monthlyInstalment)} <span className="text-[15px] font-medium text-white/60">a month</span></span>
              <span className="text-[13px] leading-normal text-white/65">With a 10% deposit ({formatRand(Math.round(l.price * 0.1))}), over {DEFAULT_TERM_YEARS} years at {PRIME_RATE}% (prime). The bank's admin fee, about {formatRand(BANK_MONTHLY_ADMIN_FEE)} a month, comes on top. An estimate, not a quote.</span>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-[#E8B73E] mt-0.5">Change the numbers <ArrowRight size={15} color="#E8B73E" /></span>
            </Link>
          )}

          {l.description?.trim() && (
            <section className="flex flex-col gap-2">
              <h2 className="font-display text-xl text-white">About this property</h2>
              {l.description.trim().split(/\n\s*\n/).map((para, i) => <p key={i} className="text-[15px] leading-[1.6] text-white/75 whitespace-pre-line">{para.trim()}</p>)}
            </section>
          )}

          <div className="flex items-center gap-3 py-3.5 border-y border-white/10">
            <span className="w-12 h-12 rounded-[14px] bg-[#1A6B5C] text-white flex items-center justify-center text-lg font-bold flex-none" aria-hidden="true">
              {(l.agentName || 'H').charAt(0).toUpperCase()}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-base font-semibold text-white truncate">{l.agentName || 'HomesConnect agent'}</span>
              <span className="block text-[13px] text-white/60 mt-0.5 truncate">{isPrivate ? 'Private seller · no commission' : l.agentAgency || 'Listing agent'}</span>
            </span>
            {!isPrivate && l.agentName && (
              <Link to={`/agent/${toSlug(l.agentName)}`} className="text-sm font-semibold text-[#E8B73E] min-h-11 flex items-center flex-none">All their homes</Link>
            )}
          </div>

          {directNumber && (
            <a href={goUrl(l.id, 'agent')} target="_blank" rel="noreferrer" className="btn-ghost h-12 py-0">
              {isPrivate ? 'WhatsApp the seller direct' : 'WhatsApp the agent direct'}
            </a>
          )}
          {isPrivate && l.makeAnOfferEnabled && maoAllowed(l.id) && (
            <Link to={`/make-offer?listing=${l.id}`} className="btn-ghost h-12 py-0">Make an offer (not binding)</Link>
          )}
          <ReportListing id={l.id} title={l.title} />
          <p className="text-[12px] text-white/40 -mt-3">Listing ID {l.id}</p>
        </div>
      </div>

      <div className="hc-pinned fixed bottom-0 inset-x-0 z-40 px-4 pt-3 border-t border-white/10 bg-[#0d1b12]/95 backdrop-blur">
        <a href={goUrl(l.id, 'hc')} target="_blank" rel="noreferrer" className="btn-wa w-full h-[54px] py-0 text-base">
          <ChatIcon size={20} /> Enquire on WhatsApp
        </a>
      </div>

      {toast && <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-[96px] z-50 px-4 py-2 rounded-full bg-white text-[#0d1b12] text-sm font-semibold">{toast}</div>}
    </div>
  );
}

function DetailSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <div aria-busy="true" aria-label="Loading home">
      <div className="relative h-[280px] hc-skel">
        <div className="hc-top absolute left-4 top-0"><button type="button" onClick={onBack} aria-label="Back" className={roundBtn}><BackIcon size={20} /></button></div>
      </div>
      <div className="px-5 pt-6 space-y-3">
        <div className="hc-skel h-3 w-24 rounded" />
        <div className="hc-skel h-7 w-3/4 rounded" />
        <div className="hc-skel h-8 w-32 rounded" />
        <div className="grid grid-cols-2 gap-2 pt-2">{[0, 1, 2, 3].map(i => <div key={i} className="hc-skel h-14 rounded-[14px]" />)}</div>
      </div>
    </div>
  );
}

// "Something wrong with this listing?": the website's own report form
// (/.netlify/functions/report-listing emails the team). It never hides the
// listing: one anonymous report must not unpublish a paid listing.
function ReportListing({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  if (state === 'sent') return <p role="status" className="text-[13px] text-white/60 min-h-11 flex items-center">Thanks. Our team will look at this listing.</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start text-[13px] font-semibold text-white/55 min-h-11 flex items-center">
        Something wrong with this listing? Tell us
      </button>
    );
  }
  const send = async () => {
    setState('sending');
    try {
      await fetch('/.netlify/functions/report-listing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: id, title, reason }) });
    } catch { /* same thank-you either way */ }
    setState('sent');
  };
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex flex-col gap-3">
      <label className="text-[13px] text-white/70">
        What's wrong? (optional)
        <textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} className="mt-1.5 w-full rounded-xl bg-white/[0.05] border border-white/10 p-3 text-[15px] text-white outline-none" />
      </label>
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost h-11 py-0 px-4">Cancel</button>
        <button type="button" onClick={send} disabled={state === 'sending'} className="btn-gold flex-1 h-11 py-0 disabled:opacity-60">{state === 'sending' ? 'Sending…' : 'Send report'}</button>
      </div>
    </div>
  );
}
