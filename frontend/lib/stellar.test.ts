import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeFreighterSignedTransaction, resolveContractId } from './stellar';

test('normalizes string responses from Freighter', () => {
  assert.equal(normalizeFreighterSignedTransaction('AAAA'), 'AAAA');
});

test('normalizes object responses from Freighter', () => {
  assert.equal(normalizeFreighterSignedTransaction({ signedTxXdr: 'BBBB' }), 'BBBB');
});

test('rejects the placeholder contract id', () => {
  assert.throws(
    () => resolveContractId('CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'),
    /NEXT_PUBLIC_CONTRACT_ID/i,
  );
});

test('accepts a properly shaped contract id', () => {
  assert.equal(
    resolveContractId('CD4V3GIYSJ3DELP2GDTRVT7DIHUGPSA5DFZETHYF3WDYD3TQGEXDKUCX'),
    'CD4V3GIYSJ3DELP2GDTRVT7DIHUGPSA5DFZETHYF3WDYD3TQGEXDKUCX',
  );
});
