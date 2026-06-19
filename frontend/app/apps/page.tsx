'use client';

import { Suspense, useMemo, useState } from 'react';
import { Shield, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useWallet } from '@/components/WalletProvider';
import { APP_RULES, createIdentityBundle, evaluateAppEligibility } from '@/lib/apps';
import { useSearchParams } from 'next/navigation';

function AppsPageContent() {
  const { address } = useWallet();
  const searchParams = useSearchParams();
  const [identity, setIdentity] = useState(() => {
    const encoded = searchParams.get('bundle');
    if (!encoded) return null;
    try {
      const raw = Buffer.from(encoded, 'base64').toString('utf8');
      return JSON.parse(raw);
    } catch {
      return null;
    }
  });

  const bundle = useMemo(() => createIdentityBundle(identity ?? {}), [identity]);
  const result = useMemo(() => evaluateAppEligibility(bundle, APP_RULES[0]), [bundle]);

  return (
    <div className="min-h-screen bg-[#FDFCF9] px-4 py-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-[#FF8C42] flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-[#111827]">Apps</h1>
            <p className="text-sm text-[#6B7280]">Use your verified ZK identity to unlock privacy-preserving app access.</p>
          </div>
        </div>

        <Card accent="info">
          <CardBody className="space-y-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#22C55E]" />
              <span className="text-sm font-semibold text-[#111827]">Your verified identity bundle</span>
            </div>
            <div className="text-sm text-[#6B7280] space-y-1">
              <div>{bundle.firstName} {bundle.lastName}</div>
              <div>{bundle.country} • {bundle.documentType}</div>
              <div>{bundle.idNumber}</div>
              {bundle.encryptedPayload && <div className="font-mono text-xs">{bundle.encryptedPayload.slice(0, 40)}…</div>}
            </div>
            <div className="text-xs text-[#9CA3AF]">
              Wallet: {address ? `${address.slice(0, 8)}…${address.slice(-6)}` : 'Not connected'}
            </div>
          </CardBody>
        </Card>

        <Card accent={result.eligible ? 'success' : 'error'}>
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#111827]">Airdrips</h2>
                <p className="text-sm text-[#6B7280]">Airdrop eligibility for verified adults in the United States.</p>
              </div>
              <Badge variant={result.eligible ? 'success' : 'error'}>
                {result.eligible ? 'Eligible' : 'Not eligible'}
              </Badge>
            </div>

            <div className="space-y-2">
              {result.reasons.map((reason) => (
                <div key={reason} className="flex items-center gap-2 text-sm text-[#111827]">
                  {result.eligible ? <CheckCircle2 className="w-4 h-4 text-[#22C55E]" /> : <AlertCircle className="w-4 h-4 text-[#EF4444]" />}
                  <span>{reason}</span>
                </div>
              ))}
            </div>

            <Button size="lg" className="w-full" disabled={!result.eligible}>
              {result.eligible ? 'Open Airdrips' : 'Not eligible for this app'}
            </Button>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="text-sm text-[#6B7280] space-y-2">
            <div className="font-semibold text-[#111827]">How it works</div>
            <div>1. KYC scan creates a verified identity bundle.</div>
            <div>2. The bundle is stored only in browser memory and can be encoded as a proof-backed link.</div>
            <div>3. Apps like Airdrips evaluate eligibility from the encrypted identity profile.</div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

export default function AppsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FDFCF9] px-4 py-8" />}> 
      <AppsPageContent />
    </Suspense>
  );
}
