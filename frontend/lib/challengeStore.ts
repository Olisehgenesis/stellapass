// ─────────────────────────────────────────────────────────────────────────────
// lib/challengeStore.ts
// Shared in-memory one-time challenge store.
// For multi-instance deployments: swap for Redis or signed HMAC tokens.
// ─────────────────────────────────────────────────────────────────────────────

const TTL_MS = 5 * 60_000; // 5 minutes

interface Entry { challenge: string; expires: number }

const store = new Map<string, Entry>();

// Prune expired entries every minute
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of store) { if (v.expires < now) store.delete(k); }
  }, 60_000);
}

export function setChallengeForAddress(address: string, challenge: string): void {
  store.set(address, { challenge, expires: Date.now() + TTL_MS });
}

export function consumeChallengeForAddress(address: string, challenge: string): boolean {
  const entry = store.get(address);
  if (!entry || entry.challenge !== challenge || entry.expires < Date.now()) return false;
  store.delete(address);
  return true;
}
