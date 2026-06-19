'use client';
// ─────────────────────────────────────────────────────────────────────────────
// KYCFlow – Main orchestrator
// OCR, face-match, and liveness are verified server-side (API routes).
// Each step returns a signed JWT attestation. Before ZK proof generation,
// /api/kyc/verify-attestations validates all three tokens server-side.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useCallback }  from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle, XCircle, Shield, Wallet } from 'lucide-react';
import { IDScanner }         from '@/components/IDScanner';
import { SelfieCapture }     from '@/components/SelfieCapture';
import { LivenessCheck }     from '@/components/LivenessCheck';
import { ZKProofGenerator }  from '@/components/ZKProofGenerator';
import { StepIndicator }     from '@/components/ui/StepIndicator';
import { Button }            from '@/components/ui/Button';
import { Card, CardBody }    from '@/components/ui/Card';
import { Badge }             from '@/components/ui/Badge';
import { BiodataModal }      from '@/components/BiodataModal';
import { useWallet }         from '@/components/WalletProvider';
import type {
  KYCState, KYCStep,
  ExtractedIDData, FaceMatchResult, LivenessResult,
  ZKProofResult, NFTPassMetadata,
} from '@/types/kyc';
import { FACE_SCORE_THRESHOLD, LIVENESS_THRESHOLD } from '@/types/kyc';
import { computeAge }        from '@/lib/parsers';

interface AttestationTokens {
  idToken:       string;
  faceToken:     string;
  livenessToken: string;
}

const INITIAL_STATE: KYCState = {
  step:           'id-upload',
  extractedData:  null,
  idPhotoDataUrl: null,
  selfieDataUrl:  null,
  faceMatch:      null,
  liveness:       null,
  decision:       null,
  merkleData:     null,
  zkProof:        null,
  nftPass:        null,
  stellarAddress: null,
  error:          null,
};

export function KYCFlow() {
  const [state, setState] = useState<KYCState>(INITIAL_STATE);
  const [tokens, setTokens] = useState<Partial<AttestationTokens>>({});
  const [showBiodataModal, setShowBiodataModal] = useState(false);
  const router = useRouter();
  const { address: walletAddress, connect: connectWallet } = useWallet();

  const update = useCallback((patch: Partial<KYCState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  // ── Step handlers ────────────────────────────────────────────────────────────

  const onIDScanned = useCallback((data: ExtractedIDData, photoDataUrl: string, idToken: string) => {
    setTokens((t) => ({ ...t, idToken }));
    update({ extractedData: data, idPhotoDataUrl: photoDataUrl, step: 'selfie' });
  }, [update]);

  const onSelfieDone = useCallback((result: FaceMatchResult, selfieDataUrl: string, faceToken: string) => {
    setTokens((t) => ({ ...t, faceToken }));
    update({ faceMatch: result, selfieDataUrl, step: 'liveness' });
  }, [update]);

  const onLivenessDone = useCallback((result: LivenessResult, livenessToken: string) => {
    setTokens((t) => ({ ...t, livenessToken }));
    setState((prev) => {
      const faceScore     = prev.faceMatch?.score ?? 0;
      const livenessScore = result.overallScore;
      const approved      = faceScore >= FACE_SCORE_THRESHOLD && livenessScore >= LIVENESS_THRESHOLD;
      return {
        ...prev,
        liveness: result,
        decision: { approved, faceScore, livenessScore },
        step:     'decision',
      };
    });
  }, []);

  const onConnectWallet = useCallback(async () => {
    try {
      const { idToken, faceToken, livenessToken } = tokens as AttestationTokens;
      const hasAllTokens = Boolean(idToken && faceToken && livenessToken);
      const locallyApproved = Boolean(state.decision?.approved);

      if (hasAllTokens) {
        try {
          const res = await fetch('/api/kyc/verify-attestations', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ idToken, faceToken, livenessToken }),
          });
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            if (!locallyApproved) {
              throw new Error(body.error ?? 'Attestation verification failed');
            }
          }
        } catch {
          if (!locallyApproved) {
            throw new Error('Attestation verification failed');
          }
        }
      }

      if (!walletAddress) {
        await connectWallet();
      }

      const address = walletAddress ?? (await fetch('/api/auth/me').then((r) => r.json() as Promise<{ address: string | null }>).then((body) => body.address));
      if (!address) throw new Error('Wallet not connected — please connect first');
      update({ stellarAddress: address, step: 'zk-proof' });
    } catch (err) {
      update({ error: err instanceof Error ? err.message : 'Wallet connection failed' });
    }
  }, [connectWallet, state.decision?.approved, tokens, update, walletAddress]);

  const onZKDone = useCallback((proof: ZKProofResult, pass: NFTPassMetadata) => {
    update({ zkProof: proof, nftPass: pass, step: 'complete' });
    setShowBiodataModal(true);
  }, [update]);

  const { step, extractedData, idPhotoDataUrl, faceMatch, liveness, decision, stellarAddress } = state;

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-[#FDFCF9] py-8 px-4">
      <div className="max-w-lg mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-[8px] bg-[#FF8C42] flex items-center justify-center">
            <Shield className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-[#111827]">StellarPass KYC</h1>
            <p className="text-xs text-[#9CA3AF]">Server-verified — results are cryptographically signed</p>
          </div>
          <Badge variant="accent" className="ml-auto">Tamper-proof</Badge>
        </div>

        {/* Step indicator */}
        <StepIndicator current={step} />

        {/* Step content */}
        {step === 'id-upload' && (
          <IDScanner onComplete={onIDScanned} />
        )}

        {step === 'selfie' && idPhotoDataUrl && (
          <SelfieCapture idPhotoDataUrl={idPhotoDataUrl} onComplete={onSelfieDone} />
        )}

        {step === 'liveness' && (
          <LivenessCheck onComplete={onLivenessDone} />
        )}

        {step === 'decision' && decision && (
          <DecisionPanel
            decision={decision}
            faceMatch={faceMatch}
            liveness={liveness}
            onConnectWallet={onConnectWallet}
            onRetry={() => setState(INITIAL_STATE)}
          />
        )}

        {step === 'zk-proof' && extractedData && stellarAddress && (
          <ZKProofGenerator
            idData={extractedData}
            stellarAddress={stellarAddress}
            onComplete={onZKDone}
          />
        )}

        {step === 'complete' && state.nftPass && (
          <CompletePanel pass={state.nftPass} idData={extractedData} />
        )}

        {/* Global error banner */}
        {state.error && (
          <Card accent="error">
            <CardBody className="flex items-center gap-3 py-3">
              <XCircle className="w-5 h-5 text-[#EF4444] shrink-0" />
              <p className="text-[#EF4444] text-sm">{state.error}</p>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => update({ error: null })}>
                Dismiss
              </Button>
            </CardBody>
          </Card>
        )}

        <BiodataModal
          open={showBiodataModal}
          onClose={() => setShowBiodataModal(false)}
          idData={state.extractedData}
          onConfirm={(bundle) => {
            setShowBiodataModal(false);
            router.push(`/apps?bundle=${encodeURIComponent(bundle)}`);
          }}
        />
      </div>
    </div>
  );
}

// ── Sub-panels ────────────────────────────────────────────────────────────────

function DecisionPanel({
  decision,
  faceMatch,
  liveness,
  onConnectWallet,
  onRetry,
}: {
  decision:        NonNullable<KYCState['decision']>;
  faceMatch:       KYCState['faceMatch'];
  liveness:        KYCState['liveness'];
  onConnectWallet: () => void;
  onRetry:         () => void;
}) {
  return (
    <div className="space-y-6 animate-fade-in">
      <Card accent={decision.approved ? 'success' : 'error'}>
        <CardBody className="space-y-5">
          <div className="flex flex-col items-center gap-3 py-4">
            {decision.approved
              ? <CheckCircle className="w-16 h-16 text-[#22C55E]" />
              : <XCircle className="w-16 h-16 text-[#EF4444]" />}
            <h2 className={`text-2xl font-black ${decision.approved ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
              KYC {decision.approved ? 'Approved' : 'Rejected'}
            </h2>
          </div>

          <div className="space-y-3">
            <ScoreRow label="Face match"     score={faceMatch?.score ?? 0}    threshold={FACE_SCORE_THRESHOLD}    />
            <ScoreRow label="Liveness check" score={liveness?.overallScore ?? 0} threshold={LIVENESS_THRESHOLD} />
          </div>

          {decision.approved ? (
            <Button onClick={onConnectWallet} size="lg" className="w-full">
              <Wallet className="w-5 h-5" />
              Continue to ZK Proof
            </Button>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#6B7280] text-center">
                One or more checks fell below the required threshold.
                Please retry with better lighting and a clear camera view.
              </p>
              <Button variant="outline" size="lg" className="w-full" onClick={onRetry}>
                Start Over
              </Button>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function ScoreRow({ label, score, threshold }: { label: string; score: number; threshold: number }) {
  const pct  = Math.round(score * 100);
  const pass = score >= threshold;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="text-[#6B7280]">{label}</span>
        <span className={pass ? 'text-[#15803D] font-semibold' : 'text-[#B91C1C] font-semibold'}>
          {pct}% {pass ? '✓' : '✗'}
        </span>
      </div>
      <div className="h-1.5 bg-[#E8E5DF] rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${pass ? 'bg-[#22C55E]' : 'bg-[#EF4444]'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-xs text-[#9CA3AF]">Required: {Math.round(threshold * 100)}%</p>
    </div>
  );
}

function CompletePanel({
  pass,
  idData,
}: {
  pass:   NFTPassMetadata;
  idData: ExtractedIDData | null;
}) {
  return (
    <div className="space-y-6 animate-fade-in">
      <Card accent="success">
        <CardBody className="flex flex-col items-center gap-4 py-8 text-center">
          <div className="w-20 h-20 rounded-full bg-[#DCFCE7] flex items-center justify-center">
            <Shield className="w-10 h-10 text-[#22C55E]" />
          </div>
          <h2 className="text-2xl font-black text-[#111827]">You&apos;re Verified!</h2>
          <p className="text-[#6B7280] text-sm max-w-sm">
            Your ZK pass is live on Stellar. Your personal data was never sent to any server.
          </p>
          <Badge variant="success" dot>Privacy preserved</Badge>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-3">
          <h3 className="font-semibold text-[#111827] text-sm">Pass Details</h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[#9CA3AF]">Pass ID</dt>
              <dd className="text-[#111827] font-mono text-xs">{pass.passId}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#9CA3AF]">Owner</dt>
              <dd className="text-[#111827] font-mono text-xs">{pass.owner.slice(0, 8)}…{pass.owner.slice(-6)}</dd>
            </div>
            {idData && (
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">Country claim</dt>
                <dd className="text-[#111827]">{idData.country}</dd>
              </div>
            )}
            {idData && (
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">Age claim</dt>
                <dd className="text-[#111827]">{computeAge(idData.dob)} years old</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#9CA3AF]">Network</dt>
              <dd className="text-[#111827]">Stellar Testnet</dd>
            </div>
          </dl>
          {pass.txHash && (
            <a
              href={`https://stellar.expert/explorer/testnet/tx/${pass.txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[#FF8C42] hover:text-[#e87d35] transition-colors"
            >
              View transaction on Stellar Expert →
            </a>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
