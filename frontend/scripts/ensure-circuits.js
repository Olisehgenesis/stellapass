const fs = require('fs');
const path = require('path');

const requiredFiles = [
  'public/circuits/kyc_verifier.wasm',
  'public/circuits/kyc_verifier_final.zkey',
  'public/circuits/verification_key.json',
];

const root = path.resolve(__dirname, '..');

for (const rel of requiredFiles) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) {
    throw new Error(`Missing required circuit artifact for Vercel build: ${rel}`);
  }
}

console.log('Circuit assets present for Vercel build.');
