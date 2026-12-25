// Saved (phone app): the homes saved with the heart, kept on this phone only.
// Shown from the live listings, so a home that has sold or been removed drops
// off with a note instead of showing old details.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import Seo from '../../lib/seo';
import { useAllHomes } from '../data';
import { useSaved } from '../saved';
import { ScreenHeader } from '../AppShell';
import { RowHomeCard, RowSkeleton } from '../HomeCards';
import { CloseIcon, HeartIcon } from '../icons';

export default function SavedScreen() {
  const { homes, loading } = useAllHomes();
  const saved = useSaved();
  const byId = useMemo(() => new Map(homes.map(l => [l.id, l])), [homes]);
  const list = saved.ids.map(id => byId.get(id)).filter(Boolean) as typeof homes;
  const gone = loading ? [] : saved.ids.filter(id => !byId.has(id));

  return (
    <div>
      <Seo title="Saved homes | HomesConnect" description="Homes you saved on HomesConnect." path="/saved" noindex />
      <ScreenHeader title="Saved" sub="Kept on this phone only" />
      <div className="px-4 pt-3 flex flex-col">
        {loading && saved.ids.length > 0 && [0, 1, 2].map(i => <RowSkeleton key={i} />)}
        {!loading && list.map(l => (
          <div key={l.id} className="border-b border-white/[0.08]">
            <RowHomeCard
              l={l}
              right={
                <button type="button" onClick={() => saved.remove(l.id)} aria-label={`Remove ${l.title} from saved`} className="w-11 h-11 rounded-full flex items-center justify-center flex-none">
                  <CloseIcon size={18} color="rgba(255,255,255,0.6)" />
                </button>
              }
            />
          </div>
        ))}
        {gone.length > 0 && (
          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex items-center justify-between gap-3">
            <p className="text-[14px] text-white/70">{gone.length === 1 ? '1 saved home is' : `${gone.length} saved homes are`} no longer listed.</p>
            <button type="button" onClick={() => gone.forEach(id => saved.remove(id))} className="text-sm font-semibold text-[#E8B73E] min-h-11 flex-none">Remove</button>
          </div>
        )}
        {!loading && !list.length && (
          <div className="mt-10 text-center flex flex-col items-center gap-3 px-4">
            <span className="w-16 h-16 rounded-full bg-white/[0.06] flex items-center justify-center"><HeartIcon size={28} /></span>
            <h2 className="font-display text-2xl text-white">No saved homes yet</h2>
            <p className="text-[15px] text-white/65">Tap the heart on any home to keep it here.</p>
            <Link to="/listings" className="btn-gold h-12 py-0 px-6 mt-2">Browse homes</Link>
          </div>
        )}
      </div>
    </div>
  );
}
