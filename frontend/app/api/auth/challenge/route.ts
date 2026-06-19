// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/challenge
// Issues a stateless, HMAC-signed challenge for wallet auth.
//
// Returns { challenge: nonce, token: signedJWT }
// The token lets the verify route confirm this challenge was legitimately
// issued by the server — no in-memory store needed (survives hot reloads).
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from 'next/server';
import { randomBytes }               from 'crypto';
import { signAttestation }           from '@/lib/serverAttestation';

export const runtime     = 'nodejs';
export const maxDuration = 10;

export async function POST(req: NextRequest) {
  let address: string;
  try {
    ({ address } = await req.json() as { address: string });
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  if (!address || typeof address !== 'string' || !/^G[A-Z2-7]{55}$/.test(address)) {
    console.error('[auth/challenge] invalid address', { address });
    return NextResponse.json({ error: 'Invalid Stellar address' }, { status: 400 });
  }

  console.info('[auth/challenge] request', { address });
  const nonce = randomBytes(32).toString('hex');
  // Sign the nonce only — address is NOT bound here because Freighter's
  // signerAddress may differ from the address authModal() returned.
  // The verify route uses signerAddress (whoever actually signed) as identity.
  const token = await signAttestation(
    { type: 'auth-challenge', nonce },
    '5m',
  );

  console.info('[auth/challenge] issued', { address, nonceLength: nonce.length });
  return NextResponse.json({ challenge: nonce, token });
}
