import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluateAppEligibility, APP_RULES } from './apps';

test('flags US adults as eligible for the airdrop app', () => {
  const result = evaluateAppEligibility({ country: 'USA', dob: '2003-03-12' }, APP_RULES[0]);
  assert.equal(result.eligible, true);
  assert.deepEqual(result.reasons, ['Country matches', 'Age requirement satisfied']);
});

test('flags minors as ineligible', () => {
  const result = evaluateAppEligibility({ country: 'USA', dob: '2020-03-12' }, APP_RULES[0]);
  assert.equal(result.eligible, false);
  assert.equal(result.reasons.includes('Age requirement satisfied'), false);
});
