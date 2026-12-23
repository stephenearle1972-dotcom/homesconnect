/** Apple's Share symbol: a square with an arrow out of the top. */
export function ShareIcon({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#3B9EFF" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className} style={{ display: 'inline-block', verticalAlign: '-4px' }}>
      <path d="M12 15V2.5M8 6.2L12 2.5l4 3.7" />
      <path d="M8.5 9.5H6A1.5 1.5 0 0 0 4.5 11v9A1.5 1.5 0 0 0 6 21.5h12a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 18 9.5h-2.5" />
    </svg>
  );
}

export function PlusSquare() {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={1.9} strokeLinecap="round" aria-hidden="true" focusable="false">
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M12 8v8M8 12h8" />
    </svg>
  );
}

/** Small phone icon for the "Get app" button. */
export function PhoneIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M11 18h2" />
    </svg>
  );
}
