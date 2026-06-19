// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/verify
// Verifies a wallet signature over a server-issued challenge token.
//
// Flow:
//   1. Verify the challenge JWT (issued by /api/auth/challenge) — stateless,
//      no in-memory store required, survives dev hot-reloads.
//   2. Decode G-address → raw 32-byte Ed25519 public key (StrKey base32)
//   3. Decode signature (base64 or hex — handles both Freighter v3/v4 + xBull)
//   4. Verify Ed25519 over raw nonce and over known wallet message prefixes
//   5. On success → issue session JWT set as httpOnly SameSite=Strict cookie
//
// Cookie name: `sp_session`.  Middleware reads it to gate routes.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse }              from 'next/server';
import { signAttestation, verifyAttestation }     from '@/lib/serverAttestation';
import { Keypair, hash }                          from '@stellar/stellar-sdk';

export const runtime    = 'nodejs';
export const maxDuration = 15;

// ── Verify Ed25519 using stellar-sdk Keypair (same tweetnacl as Freighter) ───
// Avoids crypto.subtle entirely — no Buffer pool / byteOffset issues.

function tryVerify(address: string, message: Buffer, sigBytes: Buffer): boolean {
  try {
    return Keypair.fromPublicKey(address).verify(message, sigBytes);
  } catch {
    return false;
  }
}

function decodeSignature(signature: string): Buffer {
  const s = signature.trim();
  if (/^[0-9a-fA-F]{128}$/.test(s)) {
    return Buffer.from(s, 'hex');
  }

  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

const SIGN_MESSAGE_PREFIX = 'Stellar Signed Message:\n';

const SESSION_COOKIE = 'sp_session';
const SESSION_TTL    = '8h';

export async function POST(req: NextRequest) {
  let address: string, challenge: string, token: string, signature: string;
  try {
    ({ address, challenge, token, signature } = await req.json() as {
      address: string; challenge: string; token: string; signature: string;
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  if (!address || !challenge || !token || !signature) {
    console.error('[auth/verify] missing fields', { hasAddress: Boolean(address), hasChallenge: Boolean(challenge), hasToken: Boolean(token), hasSignature: Boolean(signature) });
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  console.info('[auth/verify] start', { address, challengeLength: challenge.length, signatureLength: signature.length });

  // ── 1. Verify challenge JWT (stateless) ─────────────────────────────────
  // Note: the JWT is NOT bound to a specific address — Freighter's signerAddress
  // can differ from authModal address. We just verify the nonce is authentic.
  let claims: Record<string, unknown>;
  try {
    claims = await verifyAttestation(token);
  } catch {
    return NextResponse.json({ error: 'Invalid or expired challenge token' }, { status: 401 });
  }
  if (claims['type'] !== 'auth-challenge' || claims['nonce'] !== challenge) {
    console.error('[auth/verify] challenge mismatch', { address, nonce: claims['nonce'], expected: challenge });
    return NextResponse.json({ error: 'Challenge mismatch' }, { status: 401 });
  }

  // ── 2. Decode public key ──────────────────────────────────────────────────
  try {
    Keypair.fromPublicKey(address); // validates address format
  } catch {
    return NextResponse.json({ error: 'Invalid Stellar address' }, { status: 400 });
  }

  // ── 3. Decode signature — accept base64, base64url, or hex ───────────────
  let sigBytes: Buffer;
  try {
    sigBytes = decodeSignature(signature);
  } catch {
    return NextResponse.json({ error: 'Invalid signature encoding' }, { status: 400 });
  }

  if (sigBytes.length !== 64) {
    console.error('[auth/verify] bad sig length', sigBytes.length, 'raw:', signature.slice(0, 40));
    return NextResponse.json({ error: 'Invalid signature length' }, { status: 400 });
  }

  // ── 4. Verify against the common Stellar signMessage derivations ─────
  // Some wallets sign the raw message bytes, while others sign the SHA-256
  // hash of the prefixed message. We try the common variants to stay robust.
  const candidates = [
    { label: 'raw utf8 challenge', message: Buffer.from(challenge, 'utf8') },
    { label: 'raw hex challenge bytes', message: Buffer.from(challenge, 'hex') },
    { label: 'prefix+challenge utf8', message: Buffer.from(`${SIGN_MESSAGE_PREFIX}${challenge}`, 'utf8') },
    { label: 'prefix+challenge hex bytes', message: Buffer.from(`${SIGN_MESSAGE_PREFIX}${challenge}`, 'hex') },
    { label: 'sha256(raw utf8)', message: hash(Buffer.from(challenge, 'utf8')) },
    { label: 'sha256(prefix+challenge utf8)', message: hash(Buffer.from(`${SIGN_MESSAGE_PREFIX}${challenge}`, 'utf8')) },
  ];

  const matched = candidates.find(({ message }) => tryVerify(address, message, sigBytes));

  if (!matched) {
    console.error('[auth/verify] sig check failed', {
      address,
      sigLen:    sigBytes.length,
      sigHex:    sigBytes.toString('hex').slice(0, 32) + '…',
      challenge: challenge.slice(0, 16) + '…',
    });
    return NextResponse.json({ error: 'Signature verification failed' }, { status: 401 });
  }

  // ── 5. Issue session JWT → httpOnly cookie ────────────────────────────────
  console.info('[auth/verify] signature verified', { address, candidate: matched.label });

  const sessionToken = await signAttestation(
    { sub: address, step: 'wallet-auth', address },
    SESSION_TTL,
  );

  const isProd = process.env.NODE_ENV === 'production';
  const res = NextResponse.json({ ok: true, address });
  res.cookies.set(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'strict',
    secure:   isProd,
    path:     '/',
    maxAge:   8 * 60 * 60,
  });
  return res;
}

// DELETE /api/auth/verify → logout (clear cookie)
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'strict', path: '/', maxAge: 0 });
  return res;
}

