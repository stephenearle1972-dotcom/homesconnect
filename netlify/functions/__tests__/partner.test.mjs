// Run: node --test netlify/functions/__tests__/partner.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPartnerCode, partnerLandingPath } from '../_lib/partner.js';

test('cleanPartnerCode keeps clean codes, lower-cased', () => {
  assert.equal(cleanPartnerCode('lavendren'), 'lavendren');
  assert.equal(cleanPartnerCode(' LAVENDREN '), 'lavendren');
});

test('cleanPartnerCode rejects anything else', () => {
  for (const bad of [undefined, null, '', 'a', 'lav endren', 'lav\nendren', '<b>', 'x'.repeat(41), '../x']) {
    assert.equal(cleanPartnerCode(bad), '', String(bad));
  }
});

test('partnerLandingPath tags the agent form, or falls back to the plain form', () => {
  assert.equal(
    partnerLandingPath('Lavendren'),
    '/list-property?seller=agent&partner=lavendren&utm_source=partner&utm_medium=referral&utm_campaign=lavendren',
  );
  assert.equal(partnerLandingPath('bad code!'), '/list-property?seller=agent');
});
