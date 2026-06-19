'use client';
// ─────────────────────────────────────────────────────────────────────────────
// AuthPrompt – reads ?auth=required from the URL and auto-opens the wallet
// connect modal.  Used on the home page so middleware-redirected users are
// prompted immediately instead of seeing a blank button.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef } from 'react';
import { useSearchParams }   from 'next/navigation';
import { useWallet }         from '@/components/WalletProvider';

export function AuthPrompt() {
  const params  = useSearchParams();
  const { connect, address } = useWallet();
  const autoPromptedRef = useRef(false);

  useEffect(() => {
    const authRequired = params.get('auth') === 'required';
    if (!authRequired || address || autoPromptedRef.current) {
      return;
    }

    autoPromptedRef.current = true;
    const timer = window.setTimeout(() => {
      void connect();
    }, 400);

    return () => window.clearTimeout(timer);
  }, [params, address, connect]);

  return null;
}
