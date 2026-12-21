// Partner referral code (MOU partners who introduce estate agencies).
//
// A partner's short link (/p/<code>) lands on
// /list-property?seller=agent&partner=<code>. The code is kept on this phone
// for PARTNER_DAYS and sent with the listing, which logs it against the new
// listing id. Codes are lower-case [a-z0-9-], 2 to 40 chars.
import { WA_NUMBER } from './constants';

const KEY = 'hc_partner';
const PARTNER_DAYS = 60;
const CODE_RE = /^[a-z0-9-]{2,40}$/;

/** Display names for known partners. An unknown code still works. */
export const PARTNER_NAMES: Record<string, string> = {
  lavendren: 'Lavendren Pillay',
};

export function cleanPartnerCode(raw: unknown): string {
  const code = String(raw ?? '').trim().toLowerCase();
  return CODE_RE.test(code) ? code : '';
}

/** Read ?partner= from a query string, store it, and return the active code. */
export function capturePartner(search: string): string {
  const fromUrl = cleanPartnerCode(new URLSearchParams(search).get('partner'));
  if (fromUrl) {
    try { localStorage.setItem(KEY, JSON.stringify({ code: fromUrl, t: Date.now() })); } catch { /* private mode */ }
    return fromUrl;
  }
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return '';
    const { code, t } = JSON.parse(raw) as { code?: string; t?: number };
    if (!t || Date.now() - t > PARTNER_DAYS * 24 * 60 * 60 * 1000) return '';
    return cleanPartnerCode(code);
  } catch {
    return '';
  }
}

/**
 * WhatsApp to the HomesConnect bot, worded so the bot's talk-to-a-person
 * branch catches it ("talk to"). Do NOT add "agent" or "agency": the bot
 * treats those as "put me through to a listing's agent" and the request is
 * lost. No numbers of 3+ digits and no place names either (read as a search).
 */
export function partnerAgencyWhatsAppUrl(code: string): string {
  const name = PARTNER_NAMES[code];
  const by = name ? `${name}, partner code ${code.toUpperCase()}` : `partner code ${code.toUpperCase()}`;
  const text = `Hi HomesConnect, I'd like to talk to someone about listing with you. Referred by ${by}`;
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
}
