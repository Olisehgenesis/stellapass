'use client';
// ─────────────────────────────────────────────────────────────────────────────
// WalletProvider + useWallet hook
//
// Auth flow:
//   connect() → Stellar Wallets Kit modal → getAddress() →
//   POST /api/auth/challenge → kit.signMessage(challenge) →
//   POST /api/auth/verify    → server sets httpOnly `sp_session` cookie →
//   address stored in React state (cookie is httpOnly, never JS-readable)
//
// On every page load useEffect() calls GET /api/auth/me to hydrate state
// from an existing cookie (survives hard refresh, tab reuse).
//
// disconnect() → DELETE /api/auth/verify (clears cookie) → reset state
// ─────────────────────────────────────────────────────────────────────────────

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { StellarWalletsKit } from '@jsr/creit-tech__stellar-wallets-kit/sdk';
import { getKit } from '@/lib/walletKit';

interface WalletContextValue {
  address:    string | null;
  connecting: boolean;
  error:      string | null;
  connect:    () => Promise<void>;
  disconnect: () => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

function logWallet(step: string, details?: Record<string, unknown>) {
  console.info(`[wallet] ${step}`, details ?? {});
}

function logWalletError(step: string, error: unknown, details?: Record<string, unknown>) {
  console.error(`[wallet] ${step}`, {
    error: error instanceof Error ? error.message : error,
    ...(details ?? {}),
  });
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside <WalletProvider>');
  return ctx;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address,    setAddress]    = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error,      setError]      = useState<string | null>(null);
  const connectingRef = useRef(false);
  const router = useRouter();

  // ── Hydrate from existing session cookie on load ───────────────────────────
  useEffect(() => {
    logWallet('hydrate:start');
    fetch('/api/auth/me')
      .then((r) => r.json() as Promise<{ address: string | null }>)
      .then(({ address: addr }) => {
        if (addr) {
          logWallet('hydrate:success', { address: addr });
          setAddress(addr);
        } else {
          logWallet('hydrate:empty');
        }
      })
      .catch((err) => {
        logWalletError('hydrate:failed', err);
      });
  }, []);

  // ── Connect ────────────────────────────────────────────────────────────────
  const connect = useCallback(async () => {
    if (connectingRef.current || address) {
      logWallet('connect:skipped', { alreadyConnecting: connectingRef.current, hasAddress: Boolean(address) });
      return;
    }

    connectingRef.current = true;
    setConnecting(true);
    setError(null);
    logWallet('connect:start');
    try {
      await getKit();
      logWallet('connect:kit-ready');

      // Open wallet picker — authModal() resolves with { address } on selection
      logWallet('connect:opening-auth-modal');
      const { address: addr } = await StellarWalletsKit.authModal({});
      logWallet('connect:auth-modal-result', { address: addr });
      if (!addr) throw new Error('Wallet did not return an address');

      // Get challenge
      logWallet('connect:requesting-challenge', { address: addr });
      const challengeRes = await fetch('/api/auth/challenge', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ address: addr }),
      });
      logWallet('connect:challenge-response', { ok: challengeRes.ok, status: challengeRes.status });
      if (!challengeRes.ok) throw new Error('Failed to get auth challenge');
      const { challenge, token: challengeToken } = await challengeRes.json() as {
        challenge: string;
        token: string;
      };
      logWallet('connect:challenge-received', { challengeLength: challenge.length, tokenLength: challengeToken.length });

      // Sign with wallet (static call — SWK tracks the selected wallet internally)
      logWallet('connect:signing-message', { challengeLength: challenge.length, address: addr });
      const { signedMessage, signerAddress } = await StellarWalletsKit.signMessage(
        challenge,
        { address: addr },
      );

      // Use signerAddress (the key that actually signed) for session identity
      const signingAddr = signerAddress ?? addr;
      logWallet('connect:signature-ready', { address: signingAddr, signedLength: signedMessage.length });

      // Verify server-side → sets httpOnly cookie
      logWallet('connect:verifying-signature', { address: signingAddr });
      const verifyRes = await fetch('/api/auth/verify', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          address:   signingAddr,
          challenge,
          token:     challengeToken,
          signature: signedMessage,
        }),
      });
      logWallet('connect:verify-response', { ok: verifyRes.ok, status: verifyRes.status });
      if (!verifyRes.ok) {
        const body = await verifyRes.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? 'Signature verification failed');
      }

      setAddress(signingAddr);
      const nextPath = typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('next')
        : null;
      if (nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')) {
        logWallet('connect:redirect', { next: nextPath });
        router.replace(nextPath);
      }
      logWallet('connect:success', { address: signingAddr });
    } catch (err) {
      logWalletError('connect:failed', err, { address });
      setError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      connectingRef.current = false;
      setConnecting(false);
    }
  }, [address]);

  // ── Disconnect ─────────────────────────────────────────────────────────────
  const disconnect = useCallback(async () => {
    logWallet('disconnect:start');
    connectingRef.current = false;
    try {
      await fetch('/api/auth/verify', { method: 'DELETE' });
    } catch (err) {
      logWalletError('disconnect:cleanup-failed', err);
    }
    setAddress(null);
    setError(null);
    logWallet('disconnect:complete');
  }, []);

  return (
    <WalletContext.Provider value={{ address, connecting, error, connect, disconnect }}>
      {children}
    </WalletContext.Provider>
  );
}
