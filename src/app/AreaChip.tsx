// The area chip ("Mossel Bay") and its picker, from the towns in live stock.
// Tapping a town only picks it; the big "Show N homes" button applies it and
// closes the panel (CarsConnect's AreaPicker, after Stephen's phone test).
import { useMemo, useState } from 'react';
import type { Listing } from '../lib/types';
import Sheet from './Sheet';
import { towns, useArea } from './area';
import { ChevronDown, PinIcon, TickIcon } from './icons';

export default function AreaChip({ homes }: { homes: Listing[] }) {
  const [area, setArea] = useArea();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(area);
  const list = useMemo(() => towns(homes), [homes]);
  const known = !area || list.some(t => t.name === area);
  const count = draft ? (list.find(t => t.name === draft)?.count ?? 0) : homes.length;
  return (
    <>
      <button
        type="button"
        onClick={() => { setDraft(known ? area : ''); setOpen(true); }}
        aria-haspopup="dialog"
        aria-label={`Area: ${known && area ? area : 'all areas'}. Change area`}
        className="flex items-center gap-1 h-11 px-3 rounded-full bg-white/[0.06] border border-white/10 text-sm font-semibold min-w-0"
      >
        <PinIcon size={15} className="flex-none max-[389px]:hidden" />
        <span className="truncate">{known && area ? area : 'All areas'}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <Sheet
          title="Choose an area"
          onClose={() => setOpen(false)}
          footer={
            <div className="flex gap-2">
              <button type="button" onClick={() => setDraft('')} className="btn-ghost h-12 py-0 px-4">Clear</button>
              <button type="button" onClick={() => { setArea(draft); setOpen(false); }} className="btn-gold flex-1 h-12 py-0">
                Show {count} {count === 1 ? 'home' : 'homes'}
              </button>
            </div>
          }
        >
          <ul className="flex flex-col">
            {[{ name: '', label: 'All areas', count: homes.length }, ...list.map(t => ({ name: t.name, label: t.province ? `${t.name}, ${t.province}` : t.name, count: t.count }))].map(opt => {
              const on = opt.name === draft;
              return (
                <li key={opt.name || 'all'}>
                  <button type="button" onClick={() => setDraft(opt.name)} aria-pressed={on} className="w-full min-h-12 flex items-center justify-between gap-3 py-2 border-b border-white/10 text-left">
                    <span>
                      <span className="block text-[15px] font-semibold text-white">{opt.label}</span>
                      <span className="block text-[13px] text-white/60">{opt.count} {opt.count === 1 ? 'home' : 'homes'}</span>
                    </span>
                    {on && <span className="w-6 h-6 rounded-[7px] bg-[#E8B73E] flex items-center justify-center"><TickIcon size={14} /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}
    </>
  );
}
