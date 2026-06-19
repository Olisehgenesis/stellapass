import dynamic from 'next/dynamic';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'KYC Verification — StellarPass',
  description: 'Complete your identity verification. All processing is 100% client-side.',
};

// Dynamically import the KYC flow to disable SSR for browser-only APIs
const KYCFlow = dynamic(
  () => import('@/components/KYCFlow').then((m) => ({ default: m.KYCFlow })),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen bg-[#FDFCF9] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-[#111827] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-[#9CA3AF] text-sm">Loading KYC engine…</p>
        </div>
      </div>
    ),
  },
);

const WalletGate = dynamic(
  () => import('@/components/WalletGate').then((m) => ({ default: m.WalletGate })),
  { ssr: false },
);

export default function KYCPage() {
  return (
    <WalletGate reason="Connect your Stellar wallet to begin identity verification.">
      <KYCFlow />
    </WalletGate>
  );
}
