import assert from 'node:assert/strict';
import { buildIdentityFingerprint, createIdentityRegistry } from './identity';

const registry = createIdentityRegistry();
const fingerprint = buildIdentityFingerprint({
  firstName: 'John',
  lastName: 'Doe',
  idNumber: 'A1234567',
  dob: '1990-01-01',
  country: 'USA',
});

assert.equal(typeof fingerprint, 'string');
assert.equal(fingerprint.length > 0, true);
assert.equal(registry.register(fingerprint), true);
assert.equal(registry.register(fingerprint), false);

console.log('identity.test.ts: ok');
