// ─────────────────────────────────────────────────────────────────────────────
// Client-side Groth16 ZK proof generation (snarkjs) + BN254 serialisation
//
// PRIVACY: Private inputs (userId, country, dob, secret) are consumed inside
//          this module and NEVER returned. Only the proof + public signals are
//          returned to the caller, and only the serialised bytes go on-chain.
//
// BN254 encoding (Stellar / Soroban — Protocol 25/26):
//   G1 point → 64 bytes  (32-byte x || 32-byte y, big-endian)
//   G2 point → 128 bytes (32-byte x0 || x1 || 32-byte y0 || y1, big-endian)
//   Scalar   → U256 bigint (serialised by stellar-sdk nativeToScVal)
//
// Reference:
//   https://developers.stellar.org/docs/build/apps/zk
//   https://docs.rs/soroban-sdk/latest/soroban_sdk/_migrating/v25_bn254/index.html
// ─────────────────────────────────────────────────────────────────────────────

import type { ExtractedIDData, ZKProofResult } from '@/types/kyc';
import type { KYCLeaf, MerkleProof }           from './merkleTree';
import { COUNTRY_TO_INT }                       from '@/types/kyc';

// Paths to compiled circuit artefacts (served from /public/circuits/)
const CIRCUIT_BASE_PATH = (process.env.NEXT_PUBLIC_CIRCUITS_BASE_PATH ?? '/circuits').replace(/\/$/, '');
const CIRCUIT_WASM = `${CIRCUIT_BASE_PATH}/kyc_verifier.wasm`;
const CIRCUIT_ZKEY = `${CIRCUIT_BASE_PATH}/kyc_verifier_final.zkey`;
const CIRCUIT_VKEY = `${CIRCUIT_BASE_PATH}/verification_key.json`;

let snarkjsPromise: Promise<unknown> | null = null;
let verificationKeyPromise: Promise<any> | null = null;
let circuitArtifactsPromise: Promise<{ wasm: ArrayBuffer; zkey: ArrayBuffer }> | null = null;

// ─── Structured BN254 proof type (ready for Soroban) ─────────────────────────

export interface Groth16ProofBN254 {
  /** G1 point A (64 bytes, BN254 big-endian) */
  proofA: Uint8Array;
  /** G2 point B (128 bytes, BN254 big-endian) */
  proofB: Uint8Array;
  /** G1 point C (64 bytes, BN254 big-endian) */
  proofC: Uint8Array;
}

// ─── Main proof generation ────────────────────────────────────────────────────

/**
 * Generate a Groth16 proof entirely in the browser.
 * Private inputs are consumed here and NEVER returned.
 *
 * Public inputs layout (must match circuit + contract IDX_* constants):
 *   [0] merkle_root
 *   [1] nullifier_hash
 *   [2] stellar_address_hash
 *   [3] country_claim
 *   [4] age_upper_bound
 */
export async function generateKYCProof(
  leaf:               KYCLeaf,
  merkleProof:        MerkleProof,
  idData:             ExtractedIDData,   // PRIVATE — never sent to any server
  stellarAddress:     string,
  stellarAddressHash: bigint,
  countryClaim:       number,
  ageUpperBound:      number,
  baseUrl?:           string,
): Promise<ZKProofResult> {
  console.error('[zkProof] loading snarkjs');
  const snarkjs = await loadSnarkjs();
  console.error('[zkProof] snarkjs loaded');

  const [dobYear, dobMonth, dobDay] = idData.dob
    .split('-')
    .map((n) => parseInt(n, 10));

  const circuitInputs: Record<string, string | string[]> = {
    // ── Private ──────────────────────────────────────────────────────────────
    user_id:             strToField(leaf.userId).toString(),
    country:             strToField(leaf.country).toString(),
    dob_year:            dobYear.toString(),
    dob_month:           dobMonth.toString(),
    dob_day:             dobDay.toString(),
    stellar_address:     strToField(stellarAddress).toString(),
    secret:              leaf.secret.toString(),
    leaf_index:          leaf.index.toString(),
    merkle_path:         merkleProof.pathElements.map((e) => e.toString()),
    merkle_path_indices: merkleProof.pathIndices.map((i) => i.toString()),
    // ── Public (order matches IDX_* constants in lib.rs) ─────────────────────
    merkle_root:          merkleProof.root.toString(),
    nullifier_hash:       leaf.nullifierHash.toString(),
    stellar_address_hash: stellarAddressHash.toString(),
    country_claim:        countryClaim.toString(),
    age_upper_bound:      ageUpperBound.toString(),
  };

  console.error('[zkProof] loading circuit artifacts', { baseUrl });
  const { wasm, zkey } = await loadCircuitArtifacts(baseUrl);
  console.error('[zkProof] circuit artifacts loaded');

  const fullProve = (snarkjs as any).groth16?.fullProve;
  if (typeof fullProve !== 'function') {
    throw new Error('snarkjs groth16.fullProve is not available in this build.');
  }

  console.error('[zkProof] running fullProve');
  const { proof, publicSignals } = await fullProve(
    circuitInputs,
    new Uint8Array(wasm),
    new Uint8Array(zkey),
  );
  console.error('[zkProof] fullProve completed');

  // Serialise to BN254 bytes for the Soroban mint_pass call
  const bn254 = serializeGroth16ToBN254(proof);
  const publicInputs = normalizePublicInputs(publicSignals, {
    merkleRoot: merkleProof.root.toString(),
    nullifierHash: leaf.nullifierHash.toString(),
    stellarAddressHash: stellarAddressHash.toString(),
    countryClaim: countryClaim.toString(),
    ageUpperBound: ageUpperBound.toString(),
  });

  return {
    proof: {
      pi_a:     proof.pi_a,
      pi_b:     proof.pi_b,
      pi_c:     proof.pi_c,
      protocol: proof.protocol,
      curve:    proof.curve,
    },
    proofABytes:   bn254.proofA,
    proofBBytes:   bn254.proofB,
    proofCBytes:   bn254.proofC,
    publicInputs,
    merkleRoot:    merkleProof.root.toString(),
    nullifierHash: leaf.nullifierHash.toString(),
  };
}

// ─── BN254 serialisation ──────────────────────────────────────────────────────

/**
 * Convert a snarkjs Groth16 proof to BN254 big-endian byte arrays.
 *
 * snarkjs format:
 *   pi_a = [x_dec, y_dec, "1"]           ← G1 affine
 *   pi_b = [[x0, x1], [y0, y1], [1, 0]] ← G2 affine (Fp2)
 *   pi_c = [x_dec, y_dec, "1"]           ← G1 affine
 *
 * The contract negates A via the SDK's Neg trait: `let neg_a = -proof_a;`
 * So we pass A as-is from the frontend.
 */
export function serializeGroth16ToBN254(proof: {
  pi_a: string[];
  pi_b: string[][];
  pi_c: string[];
}): Groth16ProofBN254 {
  return {
    proofA: g1ToBytes(proof.pi_a[0], proof.pi_a[1]),
    proofB: g2ToBytes(
      proof.pi_b[0][0], proof.pi_b[0][1],
      proof.pi_b[1][0], proof.pi_b[1][1],
    ),
    proofC: g1ToBytes(proof.pi_c[0], proof.pi_c[1]),
  };
}

/** G1 affine → 64 big-endian bytes */
function g1ToBytes(xDec: string, yDec: string): Uint8Array {
  const buf = new Uint8Array(64);
  writeBigIntBE(BigInt(xDec), buf, 0,  32);
  writeBigIntBE(BigInt(yDec), buf, 32, 32);
  return buf;
}

/** G2 affine (Fp2) → 128 big-endian bytes */
function g2ToBytes(x0: string, x1: string, y0: string, y1: string): Uint8Array {
  const buf = new Uint8Array(128);
  // BN254/G2 uses Fp2 encoding: c1 || c0 for each coordinate.
  // snarkjs exposes the two Fp elements as [c0, c1], so we must swap them.
  writeBigIntBE(BigInt(x1), buf, 0,   32);
  writeBigIntBE(BigInt(x0), buf, 32,  32);
  writeBigIntBE(BigInt(y1), buf, 64,  32);
  writeBigIntBE(BigInt(y0), buf, 96,  32);
  return buf;
}

/** Write bigint as `len` big-endian bytes at `offset` into `buf`. */
function writeBigIntBE(n: bigint, buf: Uint8Array, offset: number, len: number): void {
  for (let i = len - 1; i >= 0; i--) {
    buf[offset + i] = Number(n & 0xFFn);
    n >>= 8n;
  }
}

// ─── Client-side verification (optional) ─────────────────────────────────────

export async function verifyKYCProof(
  proof:        ZKProofResult['proof'],
  publicInputs: string[],
  baseUrl?:     string,
): Promise<boolean> {
  const snarkjs = await loadSnarkjs();
  const vkey = await loadVerificationKey(baseUrl);
  const normalizedPublicInputs = normalizePublicInputs(publicInputs, {
    merkleRoot: '0',
    nullifierHash: '0',
    stellarAddressHash: '0',
    countryClaim: '0',
    ageUpperBound: '0',
  });
  return (snarkjs as any).groth16.verify(vkey, normalizedPublicInputs, proof);
}

// ─── VK byte extraction (for set_vk admin call) ───────────────────────────────

/**
 * Parse verification_key.json and return BN254 bytes for the Soroban set_vk call.
 */
export async function extractVKBytes(baseUrl?: string): Promise<{
  alphaG1:  Uint8Array;
  betaG2:   Uint8Array;
  gammaG2:  Uint8Array;
  deltaG2:  Uint8Array;
  gammaAbc: Uint8Array[];
}> {
  const vk = await loadVerificationKey(baseUrl);

  return {
    alphaG1:  g1ToBytes(vk.vk_alpha_1[0], vk.vk_alpha_1[1]),
    betaG2:   g2ToBytes(
      vk.vk_beta_2[0][0], vk.vk_beta_2[0][1],
      vk.vk_beta_2[1][0], vk.vk_beta_2[1][1],
    ),
    gammaG2:  g2ToBytes(
      vk.vk_gamma_2[0][0], vk.vk_gamma_2[0][1],
      vk.vk_gamma_2[1][0], vk.vk_gamma_2[1][1],
    ),
    deltaG2:  g2ToBytes(
      vk.vk_delta_2[0][0], vk.vk_delta_2[0][1],
      vk.vk_delta_2[1][0], vk.vk_delta_2[1][1],
    ),
    gammaAbc: (vk.IC as string[][]).map((pt) => g1ToBytes(pt[0], pt[1])),
  };
}

// ─── Utility helpers ──────────────────────────────────────────────────────────

export function countryToClaimInt(iso3: string): number {
  return COUNTRY_TO_INT[iso3.toUpperCase()] ?? 0;
}

function strToField(s: string): bigint {
  const bytes = new TextEncoder().encode(s.slice(0, 31));
  return [...bytes].reduce((acc, b) => acc * 256n + BigInt(b), 0n);
}

function normalizePublicInputs(
  publicSignals: unknown,
  fallback: {
    merkleRoot: string;
    nullifierHash: string;
    stellarAddressHash: string;
    countryClaim: string;
    ageUpperBound: string;
  },
): string[] {
  if (Array.isArray(publicSignals)) {
    const values = publicSignals.map((value) => String(value));
    if (values.length === 5) return values;
    if (values.length > 5) return values.slice(values.length - 5);
  }

  return [
    fallback.merkleRoot,
    fallback.nullifierHash,
    fallback.stellarAddressHash,
    fallback.countryClaim,
    fallback.ageUpperBound,
  ];
}

async function fetchBytes(path: string, baseUrl?: string): Promise<ArrayBuffer> {
  const resolvedUrl = resolveCircuitUrl(path, baseUrl);
  const res = await fetch(resolvedUrl);
  if (!res.ok) {
    throw new Error(
      `Circuit file not found: ${resolvedUrl}\n` +
      `Run 'cd circuits && bash setup.sh' to compile the circuit first.`,
    );
  }
  return res.arrayBuffer();
}

export function resolveCircuitUrl(path: string, baseUrl?: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (baseUrl) return new URL(path, baseUrl).toString();
  if (typeof window !== 'undefined' && window.location?.origin) {
    return new URL(path, window.location.origin).toString();
  }
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return new URL(path, process.env.NEXT_PUBLIC_APP_URL).toString();
  }
  return path;
}

async function loadSnarkjs(): Promise<any> {
  if (snarkjsPromise) return snarkjsPromise;
  snarkjsPromise = import('snarkjs');
  return snarkjsPromise;
}

async function loadVerificationKey(baseUrl?: string): Promise<any> {
  if (verificationKeyPromise) return verificationKeyPromise;

  verificationKeyPromise = (async () => {
    const resolvedUrl = resolveCircuitUrl(CIRCUIT_VKEY, baseUrl);
    const res = await fetch(resolvedUrl);
    if (!res.ok) throw new Error(`verification_key.json not found at ${resolvedUrl}`);
    return res.json();
  })().catch((err) => {
    verificationKeyPromise = null;
    throw err;
  });

  return verificationKeyPromise;
}

async function loadCircuitArtifacts(baseUrl?: string): Promise<{ wasm: ArrayBuffer; zkey: ArrayBuffer }> {
  if (circuitArtifactsPromise) return circuitArtifactsPromise;

  circuitArtifactsPromise = (async () => {
    const [wasm, zkey] = await Promise.all([
      fetchBytes(CIRCUIT_WASM, baseUrl),
      fetchBytes(CIRCUIT_ZKEY, baseUrl),
    ]);
    return { wasm, zkey };
  })().catch((err) => {
    circuitArtifactsPromise = null;
    throw err;
  });

  return circuitArtifactsPromise;
}
