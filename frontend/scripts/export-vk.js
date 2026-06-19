#!/usr/bin/env node
/**
 * export-vk.js
 * ============
 * Converts a snarkjs verification_key.json to --flag hex-bytes arguments
 * for the Soroban CLI `stellar contract invoke -- set_vk` call.
 *
 * Usage:
 *   node export-vk.js path/to/verification_key.json
 *
 * Output (stdout):
 *   --alpha_g1 <hex> --beta_g2 <hex> --gamma_g2 <hex> --delta_g2 <hex>
 *   --gamma_abc <hex0>,<hex1>,...
 *
 * Point encoding (matches Soroban BN254 SDK):
 *   G1 affine : 64 bytes  = 32-byte big-endian x || 32-byte big-endian y
 *   G2 affine : 128 bytes = 32-byte x0 || 32-byte x1 || 32-byte y0 || 32-byte y1
 */

'use strict';

const fs   = require('fs');
const path = require('path');

// ─── CLI argument ─────────────────────────────────────────────────────────────

const vkPath = process.argv[2];
if (!vkPath) {
  console.error('Usage: node export-vk.js path/to/verification_key.json');
  process.exit(1);
}

const vk = JSON.parse(fs.readFileSync(path.resolve(vkPath), 'utf8'));

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Write bigint as len big-endian bytes into buf at offset */
function writeBigIntBE(n, buf, offset, len) {
  for (let i = len - 1; i >= 0; i--) {
    buf[offset + i] = Number(n & 0xFFn);
    n >>= 8n;
  }
}

/** G1 affine → 64-byte Buffer (big-endian) */
function g1ToBytes(xDec, yDec) {
  const buf = Buffer.alloc(64);
  writeBigIntBE(BigInt(xDec), buf, 0,  32);
  writeBigIntBE(BigInt(yDec), buf, 32, 32);
  return buf;
}

/** G2 affine (Fp2) → 128-byte Buffer (big-endian) */
function g2ToBytes(x0, x1, y0, y1) {
  const buf = Buffer.alloc(128);
  // BN254/G2 uses Fp2 encoding: c1 || c0 for each coordinate.
  writeBigIntBE(BigInt(x1), buf, 0,   32);
  writeBigIntBE(BigInt(x0), buf, 32,  32);
  writeBigIntBE(BigInt(y1), buf, 64,  32);
  writeBigIntBE(BigInt(y0), buf, 96,  32);
  return buf;
}

// ─── Parse VK fields ─────────────────────────────────────────────────────────

const alphaG1 = g1ToBytes(vk.vk_alpha_1[0], vk.vk_alpha_1[1]);

const betaG2 = g2ToBytes(
  vk.vk_beta_2[0][0], vk.vk_beta_2[0][1],
  vk.vk_beta_2[1][0], vk.vk_beta_2[1][1],
);

const gammaG2 = g2ToBytes(
  vk.vk_gamma_2[0][0], vk.vk_gamma_2[0][1],
  vk.vk_gamma_2[1][0], vk.vk_gamma_2[1][1],
);

const deltaG2 = g2ToBytes(
  vk.vk_delta_2[0][0], vk.vk_delta_2[0][1],
  vk.vk_delta_2[1][0], vk.vk_delta_2[1][1],
);

// IC (gamma_abc) has NUM_PUBLIC_INPUTS+1 = 6 entries
const gammaAbc = vk.IC.map((pt) => g1ToBytes(pt[0], pt[1]));

// ─── Output as Soroban CLI flags ──────────────────────────────────────────────

const gammaAbcJson = JSON.stringify(gammaAbc.map((b) => b.toString('hex')));

process.stdout.write(
  `--alpha_g1 ${alphaG1.toString('hex')} ` +
  `--beta_g2 ${betaG2.toString('hex')} ` +
  `--gamma_g2 ${gammaG2.toString('hex')} ` +
  `--delta_g2 ${deltaG2.toString('hex')} ` +
  `--gamma_abc '${gammaAbcJson}'\n`,
);

// ─── Diagnostic summary (stderr, not captured by deploy.sh) ──────────────────

console.error('VK export summary:');
console.error(`  alpha_g1  : ${alphaG1.length} bytes`);
console.error(`  beta_g2   : ${betaG2.length} bytes`);
console.error(`  gamma_g2  : ${gammaG2.length} bytes`);
console.error(`  delta_g2  : ${deltaG2.length} bytes`);
console.error(`  gamma_abc : ${gammaAbc.length} points × ${gammaAbc[0]?.length ?? 0} bytes`);
