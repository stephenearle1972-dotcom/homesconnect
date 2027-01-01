// Partner referral code (MOU partners who introduce estate agencies).
// Lower-case [a-z0-9-], 2 to 40 chars; anything else becomes ''.
// Mirrors src/lib/partner.ts. No dependencies, so plain `node --test` works.
const CODE_RE = /^[a-z0-9-]{2,40}$/;

export function cleanPartnerCode(raw) {
  const code = String(raw ?? '').trim().toLowerCase();
  return CODE_RE.test(code) ? code : '';
}

/** Where /p/<code> sends an agency: the agent listing form, tagged. */
export function partnerLandingPath(code) {
  const c = cleanPartnerCode(code);
  const q = new URLSearchParams({ seller: 'agent' });
  if (c) {
    q.set('partner', c);
    q.set('utm_source', 'partner');
    q.set('utm_medium', 'referral');
    q.set('utm_campaign', c);
  }
  return `/list-property?${q.toString()}`;
}
