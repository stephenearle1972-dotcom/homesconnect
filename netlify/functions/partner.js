// HomesConnect — partner short link.
//   GET /p/<code>  (netlify.toml rewrites it to this function with ?code=)
// Logs a partner_link_open row to the private analytics events tab, then
// 302s to the agent listing form carrying ?partner=<code> and partner UTM
// tags. The form keeps the code and sends it with the listing, which logs a
// partner_referral row against the new listing id (see list-property.js).
// Logging is best-effort and never blocks the redirect. A bad code still
// lands on the plain form.

import { cleanPartnerCode, partnerLandingPath } from './_lib/partner.js';
import { logHcEvent } from './_lib/hcEvents.js';

export const handler = async (event) => {
  const code = cleanPartnerCode((event.queryStringParameters || {}).code);
  if (code) {
    await logHcEvent({
      event_type: 'partner_link_open',
      channel: 'web',
      meta: { partner: code, context: process.env.CONTEXT || '' },
    });
  }
  return {
    statusCode: 302,
    headers: { Location: partnerLandingPath(code), 'Cache-Control': 'no-store' },
    body: '',
  };
};
