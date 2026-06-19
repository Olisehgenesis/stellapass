// ─────────────────────────────────────────────────────────────────────────────
// middleware.ts – Next.js edge middleware
//
// Protects /kyc and /dashboard.  Uses Web Crypto API (Edge-compatible) to
// verify the HS256 JWT stored in the sp_session httpOnly cookie.
// jose is NOT imported here — we verify manually to stay edge-compatible.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from 'next/server';

export const config = {
  matcher: ['/kyc/:path*', '/dashboard/:path*'],
};

const SESSION_COOKIE = 'sp_session';

// HMAC-SHA256 JWT verify (edge-safe, no jose dependency)
async function verifyHS256JWT(token: string, secret: string): Promise<Record<string, unknown> | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, sigB64] = parts;
    const enc = new TextEncoder();

    // Import key
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );

    // Verify signature over "header.payload"
    const sigInput  = enc.encode(`${headerB64}.${payloadB64}`);
    const sigBytes  = Uint8Array.from(atob(sigB64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const valid     = await crypto.subtle.verify('HMAC', key, sigBytes, sigInput);
    if (!valid) return null;

    // Decode payload
    const json    = atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(json) as Record<string, unknown>;

    // Check expiry
    if (typeof payload['exp'] === 'number' && payload['exp'] * 1000 < Date.now()) return null;

    return payload;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const token  = req.cookies.get(SESSION_COOKIE)?.value;
  const secret = process.env.ATTESTATION_SECRET ?? 'stellarpass-dev-secret-change-in-prod';

  if (!token) return redirectToLogin(req);

  const payload = await verifyHS256JWT(token, secret);
  if (!payload || payload['step'] !== 'wallet-auth' || !payload['address']) {
    return redirectToLogin(req);
  }

  const res = NextResponse.next();
  res.headers.set('x-wallet-address', payload['address'] as string);
  return res;
}

function redirectToLogin(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = '/';
  url.searchParams.set('auth', 'required');
  url.searchParams.set('next', req.nextUrl.pathname);
  return NextResponse.redirect(url);
}
