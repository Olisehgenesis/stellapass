/**
 * Server-side attestation helpers.
 *
 * After each verification step (OCR, face, liveness) the API route signs
 * a JWT with a short TTL. The ZK proof generator reads these tokens and
 * encodes their hashes as public inputs, so the circuit proves:
 *   "A server that ran the real checks attests to these claims."
 *
 * The JWT secret lives in ATTESTATION_SECRET (env var, never in browser).
 */

import { SignJWT, jwtVerify } from 'jose';

const SECRET = new TextEncoder().encode(
  process.env.ATTESTATION_SECRET ?? 'stellarpass-dev-secret-change-in-prod',
);

const ALG   = 'HS256';
const TTL   = '10m'; // tokens expire after 10 minutes

// ── Sign ─────────────────────────────────────────────────────────────────────

export async function signAttestation(
  payload: Record<string, unknown>,
  ttl: string = TTL,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(ttl)
    .sign(SECRET);
}

// ── Verify ───────────────────────────────────────────────────────────────────

export async function verifyAttestation(token: string): Promise<Record<string, unknown>> {
  const { payload } = await jwtVerify(token, SECRET, { algorithms: [ALG] });
  return payload as Record<string, unknown>;
}
