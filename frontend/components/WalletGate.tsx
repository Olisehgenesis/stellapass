'use client';
// ─────────────────────────────────────────────────────────────────────────────
// WalletGate – wraps a page that requires wallet authentication.
// Middleware already redirects unauthenticated users, but this adds a client-
// side guard for the split-second before middleware kicks in, and provides
// a nice gate screen when the session expires mid-session.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect }        from 'react';
import { useRouter }        from 'next/navigation';
import { Shield, Wallet }   from 'lucide-react';
import { useWallet }        from '@/components/WalletProvider';
import { ConnectWalletButton } from '@/components/ConnectWalletButton';
import { Card, CardBody }   from '@/components/ui/Card';

interface WalletGateProps {
  children: React.ReactNode;
  /** Short description of why auth is needed, shown on the gate screen */
  reason?: string;
}

export function WalletGate({ children, reason }: WalletGateProps) {
  const { address, connecting } = useWallet();
  const router = useRouter();

  // If user disconnects on a protected page, go home
  useEffect(() => {
    if (!address && !connecting) {
      // Give a brief moment for hydration before deciding
      const t = setTimeout(() => {
        if (!address) router.push('/?auth=required');
      }, 600);
      return () => clearTimeout(t);
    }
  }, [address, connecting, router]);

  if (!address) {
    return (
      <div className="min-h-screen bg-[#FDFCF9] flex items-center justify-center px-4">
        <Card className="max-w-sm w-full">
          <CardBody className="flex flex-col items-center gap-5 py-10 text-center">
            <div className="w-12 h-12 rounded-[10px] bg-[#FFF0E6] flex items-center justify-center">
              <Shield className="w-6 h-6 text-[#FF8C42]" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#111827] mb-1">Wallet Required</h2>
              <p className="text-sm text-[#6B7280]">
                {reason ?? 'Connect your Stellar wallet to continue.'}
              </p>
            </div>
            <ConnectWalletButton />
          </CardBody>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
