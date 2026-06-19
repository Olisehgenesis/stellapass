import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeFreighterSignedTransaction } from './stellar';

test('normalizes string responses from Freighter', () => {
  assert.equal(normalizeFreighterSignedTransaction('AAAA'), 'AAAA');
});

test('normalizes object responses from Freighter', () => {
  assert.equal(normalizeFreighterSignedTransaction({ signedTxXdr: 'BBBB' }), 'BBBB');
});
