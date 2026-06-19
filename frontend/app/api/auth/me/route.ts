// ─────────────────────────────────────────────────────────────────────────────
// GET /api/auth/me
// Returns the currently authenticated wallet address from the session cookie.
// Used by WalletProvider to hydrate session state on page load.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from 'next/server';
import { verifyAttestation }         from '@/lib/serverAttestation';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const token = req.cookies.get('sp_session')?.value;
  if (!token) return NextResponse.json({ address: null });

  try {
    const payload = await verifyAttestation(token);
    if (payload['step'] !== 'wallet-auth') return NextResponse.json({ address: null });
    return NextResponse.json({ address: payload['address'] ?? null });
  } catch {
    return NextResponse.json({ address: null });
  }
}
