// Home (property) cards for the phone app, in the shapes of CarsConnect's car
// cards. The heart is a real <button> beside the link, never inside it, so it
// can't open the home by accident and stays a 44 px touch target.
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Listing } from '../lib/types';
import { formatRand } from '../lib/format';
import { useSaved } from './saved';
import { townOf } from './area';
import { typeName } from './filters';
import { BathIcon, BedIcon, CameraIcon, HeartIcon, SizeIcon } from './icons';

export const priceText = (l: Listing) => l.priceDisplay || (l.price ? formatRand(l.price) : 'Price on request');
export const placeText = (l: Listing) => [l.suburb, townOf(l)].filter((v, i, a) => v && a.indexOf(v) === i).join(', ') || l.province;
export const dealText = (l: Listing) => (l.type === 'rent' ? 'To let' : 'For sale');

/** Cloudinary photos asked for at about twice the shown width; anything else as it is. */
export function sizedPhoto(url: string, width: number): string {
  return url.includes('res.cloudinary.com') && url.includes('/upload/') && !/\/upload\/[^/]*w_\d/.test(url)
    ? url.replace('/upload/', `/upload/w_${width},c_fill,q_auto,f_auto/`)
    : url;
}

/** The listing's photo, or a calm tile with the property type. Never a broken image. */
export function HomePhoto({ l, src, width, className = '', eager, children, iconSize = 28 }: { l: Listing; src?: string; width: number; className?: string; eager?: boolean; children?: ReactNode; iconSize?: number }) {
  const url = (src ?? l.imageUrl ?? '').trim();
  const [stage, setStage] = useState<0 | 1 | 2>(0); // 0 sized, 1 original, 2 give up
  const show = !!url && stage < 2;
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-[#1e3428] to-[#0f2016] ${className}`}>
      {show ? (
        <img
          src={stage === 0 ? sizedPhoto(url, width) : url}
          alt={l.title}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setStage(s => (s === 0 && sizedPhoto(url, width) !== url ? 1 : 2))}
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-[12px] font-semibold text-white/50" role="img" aria-label={`${l.title} (no photo yet)`}>
          <CameraIcon size={iconSize} />
          {typeName(l.propertyType) || 'No photo yet'}
        </span>
      )}
      {children}
    </div>
  );
}

function Facts({ l, className = '' }: { l: Listing; className?: string }) {
  const bits: ReactNode[] = [];
  if (l.bedrooms > 0) bits.push(<span key="b" className="inline-flex items-center gap-1"><BedIcon size={15} />{l.bedrooms} bed</span>);
  if (l.bathrooms > 0) bits.push(<span key="ba" className="inline-flex items-center gap-1"><BathIcon size={15} />{l.bathrooms} bath</span>);
  if (l.sizeSqm > 0) bits.push(<span key="s" className="inline-flex items-center gap-1"><SizeIcon size={14} />{l.sizeSqm.toLocaleString('en-ZA')} m²</span>);
  if (!bits.length && l.propertyType) bits.push(<span key="t">{typeName(l.propertyType)}</span>);
  return bits.length ? <div className={`flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-white/70 ${className}`}>{bits}</div> : null;
}

export function SaveButton({ l, className = '' }: { l: Listing; className?: string }) {
  const saved = useSaved();
  const on = saved.has(l.id);
  return (
    <button
      type="button"
      onClick={() => saved.toggle(l.id)}
      aria-label={on ? `Remove ${l.title} from saved` : `Save ${l.title}`}
      aria-pressed={on}
      className={`absolute w-11 h-11 flex items-center justify-center ${className}`}
    >
      <span className="w-9 h-9 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">
        <HeartIcon size={17} active={on} color={on ? '#E8B73E' : '#fff'} />
      </span>
    </button>
  );
}

const pill = 'absolute h-7 px-2.5 rounded-full flex items-center text-[12px] font-bold';

/** Homes screen: full width. */
export function BigHomeCard({ l, eager }: { l: Listing; eager?: boolean }) {
  return (
    <div className="relative">
      <Link to={`/listing/${l.id}`} className="flex flex-col gap-2.5">
        <HomePhoto l={l} width={800} eager={eager} className="h-[196px] rounded-[18px]" iconSize={30}>
          <span className={`${pill} left-2.5 top-2.5 bg-black/60 text-white`}>{dealText(l)}</span>
        </HomePhoto>
        <div className="flex justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[16px] font-semibold text-white leading-snug line-clamp-2">{l.title}</div>
            <div className="text-[13px] text-white/60 mt-[3px] truncate">{placeText(l)}</div>
          </div>
          <div className="text-[17px] font-bold text-[#E8B73E] flex-none">{priceText(l)}</div>
        </div>
        <Facts l={l} />
      </Link>
      <SaveButton l={l} className="right-1 top-1" />
    </div>
  );
}

/** Home "Newest homes" row: the next card peeks in. */
export function WideHomeCard({ l, eager }: { l: Listing; eager?: boolean }) {
  return (
    <div className="relative flex-none w-[272px]">
      <Link to={`/listing/${l.id}`} className="flex flex-col gap-2">
        <HomePhoto l={l} width={560} eager={eager} className="h-[164px] rounded-2xl" />
        <div className="text-[17px] font-bold text-[#E8B73E]">{priceText(l)}</div>
        <div className="text-[15px] font-semibold text-white leading-snug truncate">{l.title}</div>
        <div className="text-[13px] text-white/60 truncate">{placeText(l)}</div>
      </Link>
      <SaveButton l={l} className="right-1 top-1" />
    </div>
  );
}

/** Short list rows (Home, Saved). */
export function RowHomeCard({ l, right }: { l: Listing; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-3.5 py-2 min-h-[64px]">
      <Link to={`/listing/${l.id}`} className="flex flex-1 min-w-0 items-center gap-3.5">
        <HomePhoto l={l} width={160} className="w-[76px] h-16 rounded-[14px] flex-none" iconSize={20} />
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold text-white truncate">{l.title}</span>
          <span className="block text-[13px] text-white/60 mt-0.5 truncate">{placeText(l)}</span>
          <span className="block text-[14px] font-bold text-[#E8B73E] mt-0.5">{priceText(l)}</span>
        </span>
      </Link>
      {right}
    </div>
  );
}

export function BigCardSkeleton() {
  return (
    <div className="flex flex-col gap-2.5" aria-hidden="true">
      <div className="hc-skel h-[196px] rounded-[18px]" />
      <div className="hc-skel h-4 w-3/4 rounded" />
      <div className="hc-skel h-3 w-1/2 rounded" />
    </div>
  );
}
export function WideCardSkeleton() {
  return (
    <div className="flex-none w-[272px] flex flex-col gap-2.5" aria-hidden="true">
      <div className="hc-skel h-[164px] rounded-2xl" />
      <div className="hc-skel h-4 w-1/2 rounded" />
      <div className="hc-skel h-3 w-3/4 rounded" />
    </div>
  );
}
export function RowSkeleton() {
  return (
    <div className="flex items-center gap-3.5 py-2" aria-hidden="true">
      <div className="hc-skel w-[76px] h-16 rounded-[14px]" />
      <div className="flex-1 space-y-2"><div className="hc-skel h-4 w-3/4 rounded" /><div className="hc-skel h-3 w-1/2 rounded" /></div>
    </div>
  );
}
