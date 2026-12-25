// Bottom sheet for the area picker and the Homes filters. A real dialog:
// focus moves in, Escape closes, focus returns to the button that opened it.
// Copied from CarsConnect's src/app/Sheet.tsx, including its phone-test fixes:
// drawn outside the animated screen (a portal) so it sits above the tab bar,
// the tab bar hides while it is open, and only the middle list scrolls. The ×
// and the dimmed background close WITHOUT applying; only the footer button applies.
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './icons';

let openSheets = 0;

export default function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    openSheets += 1;
    document.documentElement.dataset.hcSheet = 'open';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      openSheets -= 1;
      if (openSheets <= 0) { openSheets = 0; delete document.documentElement.dataset.hcSheet; }
      opener?.focus?.();
    };
  }, [onClose]);

  const sheet = (
    <div className="fixed inset-0 z-[100] flex flex-col justify-end">
      <button type="button" aria-label="Close without applying" onClick={onClose} className="absolute inset-0 bg-black/60 cursor-default" tabIndex={-1} />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="hc-sheet hc-sheet-panel relative bg-[#15261c] border-t border-white/10 rounded-t-3xl flex flex-col outline-none">
        <div className="flex-none flex items-center justify-between px-4 pt-3 pb-2 border-b border-white/10">
          <h2 className="font-display text-xl text-white">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close without applying" className="w-11 h-11 rounded-full flex items-center justify-center">
            <CloseIcon size={20} />
          </button>
        </div>
        <div data-sheet-scroll className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3">{children}</div>
        {footer && <div data-sheet-footer className="hc-sheet-footer flex-none px-4 pt-3 border-t border-white/10 bg-[#15261c]">{footer}</div>}
      </div>
    </div>
  );
  const target = (document.querySelector('.hc-app') as HTMLElement | null) || document.body;
  return createPortal(sheet, target);
}
