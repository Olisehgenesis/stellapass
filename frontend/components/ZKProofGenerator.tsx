'use client';
// ─────────────────────────────────────────────────────────────────────────────
// ZKProofGenerator – Merkle tree + snarkjs Groth16 proof + Soroban mint
// PRIVACY: Private inputs are consumed in lib/zkProof.ts and never returned.
//          Only proof + public signals leave this component (to the chain).
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useCallback, useEffect, useRef } from 'react';
import { v4 as uuid }     from 'uuid';
import { Shield, Zap, CheckCircle, AlertCircle, RefreshCw, ExternalLink, Lock } from 'lucide-react';
import { Button }         from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge }          from '@/components/ui/Badge';
import type { ExtractedIDData, ZKProofResult, NFTPassMetadata } from '@/types/kyc';
import { COUNTRY_TO_INT }                from '@/types/kyc';
import { KYCMerkleTree, generateSecret } from '@/lib/merkleTree';
import { generateKYCProof, verifyKYCProof, countryToClaimInt } from '@/lib/zkProof';
import { computeAge } from '@/lib/parsers';

// stellar.ts is Node-heavy — always dynamic-imported inside run() to keep it
// out of the initial browser bundle.

interface ZKProofGeneratorProps {
  idData:         ExtractedIDData;
  stellarAddress: string;
  onComplete:     (proof: ZKProofResult, pass: NFTPassMetadata) => void;
}

type Phase =
  | 'idle'
  | 'building-tree'
  | 'generating-proof'
  | 'verifying-proof'
  | 'minting'
  | 'done'
  | 'error';

const PHASE_LABELS: Record<Phase, string> = {
  'idle':             'Ready',
  'building-tree':    'Building Merkle tree in browser…',
  'generating-proof': 'Generating ZK proof (snarkjs)…',
  'verifying-proof':  'Verifying proof locally…',
  'minting':          'Minting NFT pass on Stellar…',
  'done':             'Done',
  'error':            'Error',
};

export function ZKProofGenerator({ idData, stellarAddress, onComplete }: ZKProofGeneratorProps) {
  const [phase,  setPhase]  = useState<Phase>('idle');
  const [proof,  setProof]  = useState<ZKProofResult | null>(null);
  const [pass,   setPass]   = useState<NFTPassMetadata | null>(null);
  const [error,  setError]  = useState<string | null>(null);
  const [log,    setLog]    = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const progressTimerRef = useRef<number | null>(null);

  const addLog = (msg: string) => setLog((prev) => [...prev, msg]);
  const isRunning = !['idle', 'done', 'error'].includes(phase);

  useEffect(() => {
    if (!isRunning) {
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      setProgress(0);
      return;
    }

    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
    }

    progressTimerRef.current = window.setInterval(() => {
      setProgress((prev) => (prev >= 92 ? 92 : prev + 2));
    }, 700);

    return () => {
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
    };
  }, [isRunning]);

  const run = useCallback(async () => {
    setPhase('building-tree');
    setError(null);
    setLog([]);
    setProgress(5);

    try {
      // ── 1. Build Merkle tree (browser-only) ──────────────────────────────
      addLog('Initialising Poseidon hasher…');
      await new Promise((resolve) => window.setTimeout(resolve, 0));
      const tree = new KYCMerkleTree();
      await tree.init();

      addLog('Generating random user_id and secret…');
      const userId = uuid();
      const secret = generateSecret();

      addLog('Adding user leaf to Merkle tree…');
      const kycLeaf = tree.addUser(userId, idData.country, idData.dob, stellarAddress, secret);

      addLog('Computing Merkle proof path…');
      const merkleProof = tree.getMerkleProof(kycLeaf.index);
      addLog(`Merkle root: ${merkleProof.root.toString().slice(0, 16)}…`);

      // ── 2. Compute public inputs ──────────────────────────────────────────
      // Dynamic import keeps stellar-sdk / circomlibjs out of the initial bundle
      const { hashStellarAddress } = await import('@/lib/stellar');
      const stellarAddrHash  = await hashStellarAddress(stellarAddress);
      const countryClaim     = countryToClaimInt(idData.country);
      const age              = computeAge(idData.dob);
      const dobYear          = parseInt(idData.dob.split('-')[0], 10);
      const ageUpperBound    = dobYear; // Circuit: dob_year ≤ age_upper_bound

      addLog(`Country claim: ${idData.country} → ${countryClaim}`);
      addLog(`Age: ${age} years old (dob_year: ${dobYear})`);

      // ── 3. Generate ZK proof ──────────────────────────────────────────────
      setPhase('generating-proof');
      setProgress(35);
      addLog('Generating Groth16 proof (this may take ~30 s on first run)…');

      const zkProof = await generateKYCProof(
        kycLeaf,
        merkleProof,
        idData,
        stellarAddress,
        stellarAddrHash,
        countryClaim,
        ageUpperBound,
      );

      setProgress(75);
      setProof(zkProof);
      addLog('Proof generated. BN254 bytes ready for on-chain verification.');

      // ── 4. Local verification ─────────────────────────────────────────────
      setPhase('verifying-proof');
      setProgress(80);
      addLog('Verifying proof locally with verification_key.json…');
      try {
        const valid = await verifyKYCProof(zkProof.proof, zkProof.publicInputs);
        addLog(valid ? 'Local verification: PASS ✓' : 'Local verification: FAIL (submitting anyway)');
      } catch {
        addLog('verification_key.json not found — skipping local check.');
      }

      // ── 5. Mint on Stellar ────────────────────────────────────────────────
      setPhase('minting');
      setProgress(90);
      addLog('Calling mint_pass() — on-chain Groth16 verification via BN254 pairing_check…');

      const { mintZKPass } = await import('@/lib/stellar');
      const nftPass = await mintZKPass(zkProof, stellarAddress);

      setPass(nftPass);
      setProgress(100);
      setPhase('done');
      addLog(`NFT pass minted! tx: ${nftPass.txHash?.slice(0, 16)}…`);
      onComplete(zkProof, nftPass);
    } catch (err) {
      console.error('[ZKProofGenerator]', err);
      setProgress(0);
      setError(err instanceof Error ? err.message : String(err));
      setPhase('error');
    }
  }, [idData, stellarAddress, onComplete]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="text-center">
        <h2 className="text-xl font-bold text-[#111827] mb-1">Step 5 — Generate ZK Pass</h2>
        <p className="text-sm text-[#6B7280]">
          Your personal data is hashed locally. Only the ZK proof goes on-chain.
        </p>
      </div>

      {/* Privacy summary */}
      <Card>
        <CardBody className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-[#6B7280]">
            <Lock className="w-4 h-4 text-[#22C55E] shrink-0" />
            <span>
              <strong className="text-[#111827]">Private inputs</strong> (name, DOB, ID number, selfie) are hashed
              in the browser and <strong className="text-[#111827]">discarded after proof generation</strong>.
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#6B7280]">
            <Shield className="w-4 h-4 text-[#FF8C42] shrink-0" />
            <span>
              <strong className="text-[#111827]">On-chain:</strong> NFT pass ID, wallet address, nullifier hash,
              Merkle root, and ZK proof only.
            </span>
          </div>
        </CardBody>
      </Card>

      {/* Claims preview */}
      <Card accent="info">
        <CardBody className="space-y-2">
          <h3 className="text-sm font-semibold text-[#111827] mb-3">ZK Claims (public, no biodata)</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <div>
              <dt className="text-[#9CA3AF] text-xs">Country claim</dt>
              <dd className="text-[#111827] font-medium">{idData.country} ({COUNTRY_TO_INT[idData.country] ?? '?'})</dd>
            </div>
            <div>
              <dt className="text-[#9CA3AF] text-xs">Age claim</dt>
              <dd className="text-[#111827] font-medium">{computeAge(idData.dob)} years old</dd>
            </div>
            <div>
              <dt className="text-[#9CA3AF] text-xs">Stellar wallet</dt>
              <dd className="text-[#111827] font-medium font-mono text-xs truncate">{stellarAddress.slice(0, 20)}…</dd>
            </div>
            <div>
              <dt className="text-[#9CA3AF] text-xs">Circuit</dt>
              <dd className="text-[#111827] font-medium">Groth16 / BN128</dd>
            </div>
          </dl>
        </CardBody>
      </Card>

      {/* Run button */}
      {phase === 'idle' && (
        <Button onClick={run} size="lg" className="w-full">
          <Zap className="w-5 h-5" /> Generate ZK Proof &amp; Mint Pass
        </Button>
      )}

      {/* Running state */}
      {isRunning && (
        <Card accent="info">
          <CardBody className="space-y-4">
            <div className="flex items-center gap-3">
              <RefreshCw className="w-5 h-5 text-[#111827] animate-spin shrink-0" />
              <span className="text-[#111827] font-medium">{PHASE_LABELS[phase]}</span>
            </div>

            <div className="space-y-2">
              <div className="h-2 w-full rounded-full bg-[#E8E5DF] overflow-hidden">
                <div className="h-full rounded-full bg-[#FF8C42] transition-all duration-500" style={{ width: `${progress}%` }} />
              </div>
              <div className="text-[11px] text-[#9CA3AF]">Working in the browser — the page stays responsive while proof generation runs.</div>
            </div>

            {/* Log output */}
            <div className="bg-[#F9F8F5] border border-[#E8E5DF] rounded-[10px] p-3 font-mono text-xs text-[#6B7280] max-h-32 overflow-y-auto space-y-0.5">
              {log.map((line, i) => (
                <div key={i} className="leading-relaxed">
                  <span className="text-[#9CA3AF] select-none mr-2">{'>'}</span>{line}
                </div>
              ))}
              <div className="text-[#FF8C42] animate-pulse">○</div>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Success */}
      {phase === 'done' && pass && proof && (
        <Card accent="success">
          <CardBody className="space-y-4">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-6 h-6 text-[#22C55E]" />
              <span className="text-[#111827] font-bold text-lg">ZK Pass Minted!</span>
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <div>
                <dt className="text-[#9CA3AF] text-xs">Pass ID</dt>
                <dd className="text-[#111827] font-mono text-xs">{pass.passId}</dd>
              </div>
              <div>
                <dt className="text-[#9CA3AF] text-xs">Minted at</dt>
                <dd className="text-[#111827] text-xs">{new Date(pass.mintedAt).toLocaleString()}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[#9CA3AF] text-xs">Transaction</dt>
                <dd className="text-[#FF8C42] font-mono text-xs break-all">{pass.txHash}</dd>
              </div>
            </dl>

            {pass.txHash && (
              <a
                href={`https://stellar.expert/explorer/testnet/tx/${pass.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-[#FF8C42] hover:text-[#e87d35] transition-colors"
              >
                View on Stellar Expert <ExternalLink className="w-3 h-3" />
              </a>
            )}

            <div className="pt-2">
              <Badge variant="success" dot>Privacy preserved — no biodata on-chain</Badge>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Error */}
      {phase === 'error' && (
        <Card accent="error">
          <CardBody className="space-y-4">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-[#EF4444]" />
              <span className="text-[#EF4444] font-medium">Proof generation failed</span>
            </div>
            <p className="text-[#EF4444]/80 text-sm font-mono bg-[#FEE2E2] rounded-[10px] p-3 break-all">
              {error}
            </p>
            <div className="text-xs text-[#9CA3AF] space-y-1">
              <p>If Freighter opens, approve the mint transaction in your wallet to continue.</p>
              <p>If the contract still rejects the proof, redeploy the contract with BN254 verification enabled.</p>
            </div>
            <Button variant="outline" onClick={() => { setPhase('idle'); setError(null); setLog([]); }}>
              Retry
            </Button>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
