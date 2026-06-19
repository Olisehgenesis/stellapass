import assert from 'node:assert/strict';
import { resolveCircuitUrl } from './zkProof';

assert.equal(
  resolveCircuitUrl('/circuits/kyc_verifier.wasm', 'http://localhost:3003'),
  'http://localhost:3003/circuits/kyc_verifier.wasm',
);
assert.equal(
  resolveCircuitUrl('kyc_verifier.wasm', 'https://example.com/app'),
  'https://example.com/app/kyc_verifier.wasm',
);

console.log('zkProof.test.ts: ok');
