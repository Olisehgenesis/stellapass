'use client';
// ─────────────────────────────────────────────────────────────────────────────
// SiteNav – top navigation bar.
// Public links are always visible; wallet button shows auth state.
// ─────────────────────────────────────────────────────────────────────────────

import Link                    from 'next/link';
import { Shield }              from 'lucide-react';
import { ConnectWalletButton } from '@/components/ConnectWalletButton';
import { useWallet }           from '@/components/WalletProvider';

export function SiteNav() {
  const { address } = useWallet();

  return (
    <nav className="sticky top-0 z-50 bg-[#FDFCF9]/90 backdrop-blur-sm border-b border-[#E8E5DF]">
      <div className="max-w-5xl mx-auto flex items-center justify-between px-4 h-14">

        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 font-bold text-[#111827]">
          <div className="w-7 h-7 rounded-[6px] bg-[#FF8C42] flex items-center justify-center">
            <Shield className="w-4 h-4 text-white" />
          </div>
          StellarPass
        </Link>

        {/* Nav links — only show dashboard link when connected */}
        <div className="hidden sm:flex items-center gap-6 text-sm text-[#6B7280]">
          <Link href="/" className="hover:text-[#111827] transition-colors">Home</Link>
          {address && (
            <Link href="/dashboard" className="hover:text-[#111827] transition-colors">
              Dashboard
            </Link>
          )}
          {address && (
            <Link href="/kyc" className="hover:text-[#111827] transition-colors">
              KYC
            </Link>
          )}
          <Link href="/apps" className="hover:text-[#111827] transition-colors">
            Apps
          </Link>
          <Link href="/docs" className="hover:text-[#111827] transition-colors">
            Docs
          </Link>
        </div>

        {/* Wallet button */}
        <ConnectWalletButton />
      </div>
    </nav>
  );
}
