'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Shield, ExternalLink, CheckCircle, ArrowLeft } from 'lucide-react';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge }          from '@/components/ui/Badge';
import { Button }         from '@/components/ui/Button';
import { WalletGate }     from '@/components/WalletGate';
import { useWallet }      from '@/components/WalletProvider';

// checkHasPass uses stellar-sdk — dynamic import to keep it out of the bundle
async function getHasPass(address: string): Promise<boolean> {
  const { checkHasPass } = await import('@/lib/stellar');
  return checkHasPass(address);
}

function DashboardContent() {
  const { address } = useWallet();
  const [hasPass, setHasPass] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!address) { setLoading(false); return; }
    getHasPass(address)
      .then((pass) => setHasPass(pass))
      .finally(() => setLoading(false));
  }, [address]);

  return (
    <div className="min-h-screen bg-[#FDFCF9] py-16 px-6">
      <div className="max-w-lg mx-auto space-y-6">

        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-[#6B7280] hover:text-[#111827] transition-colors duration-150">
          <ArrowLeft className="w-4 h-4" /> Back to home
        </Link>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[8px] bg-[#FF8C42] flex items-center justify-center">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-[#111827]">Dashboard</h1>
        </div>

        {loading ? (
          <Card>
            <CardBody className="flex items-center justify-center py-12">
              <div className="w-8 h-8 border-2 border-[#111827] border-t-transparent rounded-full animate-spin" />
            </CardBody>
          </Card>
        ) : (
          <>
            <Card>
              <CardBody className="space-y-3">
                <h2 className="font-semibold text-[#111827] text-sm">Connected Wallet</h2>
                <p className="font-mono text-[#6B7280] text-sm break-all">{address}</p>
              </CardBody>
            </Card>

            <Card accent={hasPass ? 'success' : 'info'}>
              <CardBody className="flex items-center gap-4">
                {hasPass ? (
                  <CheckCircle className="w-8 h-8 text-[#22C55E] shrink-0" />
                ) : (
                  <Shield className="w-8 h-8 text-[#9CA3AF] shrink-0" />
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-[#111827]">ZK Pass</span>
                    <Badge variant={hasPass ? 'success' : 'warning'} dot>
                      {hasPass ? 'Active' : 'Not minted'}
                    </Badge>
                  </div>
                  <p className="text-sm text-[#6B7280]">
                    {hasPass
                      ? 'Your identity is verified. This pass can be used for on-chain gating.'
                      : 'Complete KYC verification to mint your ZK pass.'}
                  </p>
                </div>
              </CardBody>
            </Card>

            {!hasPass && (
              <Link href="/kyc">
                <Button size="lg" className="w-full">Start KYC Verification</Button>
              </Link>
            )}

            {hasPass && (
              <a
                href={`https://stellar.expert/explorer/testnet/accounts/${address}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button variant="outline" size="lg" className="w-full">
                  <ExternalLink className="w-4 h-4" />
                  View on Stellar Expert
                </Button>
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <WalletGate reason="Connect your Stellar wallet to view your ZK pass status.">
      <DashboardContent />
    </WalletGate>
  );
}

