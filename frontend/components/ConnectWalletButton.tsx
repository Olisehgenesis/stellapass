'use client';
// ─────────────────────────────────────────────────────────────────────────────
// ConnectWalletButton – shows wallet state and opens the Stellar Wallets Kit
// picker modal on click.  Used in the nav bar and on gated-page gate screens.
// ─────────────────────────────────────────────────────────────────────────────

import { Wallet, LogOut, Loader2, ChevronDown } from 'lucide-react';
import { useWallet }    from '@/components/WalletProvider';
import { Button }       from '@/components/ui/Button';

function shortAddr(addr: string) {
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

export function ConnectWalletButton() {
  const { address, connecting, error, connect, disconnect } = useWallet();

  if (connecting) {
    return (
      <Button variant="outline" size="sm" disabled>
        <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
        Connecting…
      </Button>
    );
  }

  if (address) {
    return (
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#F3F4F6] border border-[#E8E5DF] text-sm font-mono text-[#111827]">
          <div className="w-2 h-2 rounded-full bg-[#22C55E]" />
          {shortAddr(address)}
        </div>
        <button
          onClick={disconnect}
          title="Disconnect wallet"
          className="p-1.5 rounded-[6px] text-[#6B7280] hover:text-[#EF4444] hover:bg-[#FEF2F2] transition-colors"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="accent" size="sm" onClick={connect}>
        <Wallet className="w-3.5 h-3.5 mr-1.5" />
        Connect Wallet
      </Button>
      {error && <p className="text-xs text-[#EF4444] max-w-[200px] text-right">{error}</p>}
    </div>
  );
}
