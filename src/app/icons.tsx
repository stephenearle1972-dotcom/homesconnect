// Icons for the phone app (same drawing style as CarsConnect's app icons).
// Decorative only: each sits next to a text label or inside a control with an aria-label.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number; color?: string };
const base = ({ size = 20, ...rest }: P) => ({ width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true as const, focusable: 'false' as const, ...rest });
const stroke = (color: string, width = 2) => ({ fill: 'none', stroke: color, strokeWidth: width, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });
type A = P & { active?: boolean };

const HOUSE = 'M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z';
export function HomeIcon({ active, color = '#fff', ...p }: A) {
  return active ? <svg {...base(p)} fill={color}><path d={HOUSE} /></svg> : <svg {...base(p)} {...stroke(color, 1.9)}><path d={HOUSE} /></svg>;
}
export function HomesIcon({ active, color = '#fff', ...p }: A) {
  // two houses
  const d = 'M2 12l5-4.5 5 4.5v8H2zM12 9.5l5-4.5 5 4.5V20h-10';
  return active ? <svg {...base(p)}><path d={d} fill={color} stroke={color} strokeWidth={1.4} strokeLinejoin="round" /></svg> : <svg {...base(p)} {...stroke(color, 1.9)}><path d={d} /></svg>;
}
export function CalcIcon({ active, color = '#fff', ...p }: A) {
  const keys = 'M8 7h8v3H8zM8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17.5h.01M12 17.5h.01M15.5 17.5h.01';
  return active
    ? <svg {...base(p)}><rect x="5" y="3" width="14" height="18" rx="2" fill={color} /><path d={keys} {...stroke('#0d1b12', 1.9)} /></svg>
    : <svg {...base(p)} {...stroke(color, 1.9)}><rect x="5" y="3" width="14" height="18" rx="2" /><path d={keys} /></svg>;
}
export function HeartIcon({ active, color = '#fff', ...p }: A) {
  return <svg {...base(p)} fill={active ? color : 'none'} stroke={color} strokeWidth={active ? 1.9 : 2.1} strokeLinejoin="round"><path d="M12 20s-7-4.4-9-9a4.9 4.9 0 0 1 9-3 4.9 4.9 0 0 1 9 3c-2 4.6-9 9-9 9z" /></svg>;
}
export function SparkIcon({ active, color = '#fff', ...p }: A) {
  return <svg {...base(p)} fill={active ? color : 'none'} stroke={color} strokeWidth={1.9} strokeLinejoin="round"><path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z" /><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></svg>;
}
export const SearchIcon = ({ color = '#fff', ...p }: P) => <svg {...base(p)} {...stroke(color, 2.2)}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>;
export const PinIcon = ({ color = '#E8B73E', ...p }: P) => <svg {...base(p)} fill={color}><path d="M12 22s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zm0-9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" /></svg>;
export const ChevronDown = ({ color = '#fff', ...p }: P) => <svg {...base(p)} {...stroke(color, 2.4)}><path d="M6 9l6 6 6-6" /></svg>;
export const ArrowRight = ({ color = '#fff', ...p }: P) => <svg {...base(p)} {...stroke(color, 2.4)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const BackIcon = ({ color = '#fff', ...p }: P) => <svg {...base(p)} {...stroke(color, 2.4)}><path d="M15 18l-6-6 6-6" /></svg>;
export const ShareIcon = ({ color = '#fff', ...p }: P) => <svg {...base(p)} {...stroke(color, 2.1)}><path d="M12 3v13M7 8l5-5 5 5M5 14v6h14v-6" /></svg>;
export const CameraIcon = ({ color = 'rgba(255,255,255,0.45)', ...p }: P) => <svg {...base(p)} {...stroke(color, 1.6)}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
export const ChatIcon = ({ color = '#fff', ...p }: P) => <svg {...base(p)} {...stroke(color, 2.1)}><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.3-4.4A9 9 0 1 1 21 12z" /></svg>;
export const FilterIcon = ({ color = '#fff', ...p }: P) => <svg {...base(p)} {...stroke(color, 2.1)}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>;
export const TickIcon = ({ color = '#0d1b12', ...p }: P) => <svg {...base(p)} {...stroke(color, 3.2)}><path d="M5 12l5 5 9-10" /></svg>;
export const CloseIcon = ({ color = '#fff', ...p }: P) => <svg {...base(p)} {...stroke(color, 2.4)}><path d="M6 6l12 12M18 6L6 18" /></svg>;
export const BedIcon = ({ color = 'currentColor', ...p }: P) => <svg {...base(p)} {...stroke(color, 1.8)}><path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5h.01" /></svg>;
export const BathIcon = ({ color = 'currentColor', ...p }: P) => <svg {...base(p)} {...stroke(color, 1.8)}><path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM6 12V6a2 2 0 0 1 3.5-1.3M7 19l-1 2M17 19l1 2" /></svg>;
export const CarIcon = ({ color = 'currentColor', ...p }: P) => <svg {...base(p)} {...stroke(color, 1.8)}><path d="M3 13l2-6h14l2 6v5H3zM7 18v2M17 18v2M3 13h18" /></svg>;
export const SizeIcon = ({ color = 'currentColor', ...p }: P) => <svg {...base(p)} {...stroke(color, 1.8)}><path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6" /></svg>;

// Property-type tile glyphs (Home screen). Anything else gets the house.
export const TYPE_PATHS: Record<string, string> = {
  house: HOUSE,
  apartment: 'M5 21V4h10v17M15 9h4v12M8 7h1M11 7h1M8 10.5h1M11 10.5h1M8 14h1M11 14h1M9 21v-3h2v3M3 21h18',
  townhouse: 'M2 21V11l5-4 5 4 5-4 5 4v10M7 21v-4M17 21v-4M2 21h20',
  'vacant land': 'M3 18c3-2 6-2 9 0s6 2 9 0M3 14c3-2 6-2 9 0s6 2 9 0M8 10V5l4 2-4 2',
  farm: 'M3 21V11l6-5 6 5v10M15 13h6v8M3 21h18M8 21v-5h2v5M18 13V9',
  commercial: 'M3 21V8l9-5 9 5v13M3 21h18M7 12h3v3H7zM14 12h3v3h-3zM10 21v-3h4v3',
  industrial: 'M3 21V10l5 3V10l5 3V10l5 3V5h3v16zM3 21h18',
};
