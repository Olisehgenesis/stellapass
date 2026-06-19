import Link from 'next/link';
import { Suspense } from 'react';
import {
  Shield, Lock, Zap, Eye, CheckCircle, ArrowRight,
  ScanLine, Camera, Fingerprint, Cpu,
} from 'lucide-react';
import { AuthPrompt } from '@/components/AuthPrompt';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#FDFCF9]">
      {/* Opens connect-wallet modal if middleware redirected here */}
      <Suspense fallback={null}>
        <AuthPrompt />
      </Suspense>
      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-5xl md:text-7xl font-black mb-6 leading-[1.05] text-[#111827]">
            KYC Without
            <br />
            <span className="text-[#FF8C42]">
              Exposing Your Data
            </span>
          </h1>

          <p className="text-xl text-[#6B7280] mb-10 max-w-2xl mx-auto leading-relaxed">
            Scan your ID, capture a selfie, pass a liveness check — all in your browser.
            Your biodata&nbsp;<strong className="text-[#111827]">never leaves your device</strong>.
            Only a ZK proof is stored on Stellar.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/kyc"
              className="flex items-center gap-2 px-8 py-4 rounded-[12px] bg-[#111827] hover:bg-[#1f2937] text-white font-semibold text-lg transition-all duration-150 active:scale-[0.98] shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
            >
              Get Your ZK Pass <ArrowRight className="w-5 h-5" />
            </Link>
            <a
              href="#how-it-works"
              className="flex items-center gap-2 px-8 py-4 rounded-[12px] border border-[#E8E5DF] bg-white text-[#6B7280] hover:text-[#111827] hover:bg-[#F9F8F5] font-semibold text-lg transition-all duration-150"
            >
              How It Works
            </a>
          </div>
        </div>
      </section>

      {/* ── Privacy badges ──────────────────────────────────────────────────── */}
      <section className="py-12 px-6 border-y border-[#E8E5DF] bg-white">
        <div className="max-w-4xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { icon: Shield,      label: 'No Server Storage',   desc: 'Zero backend databases' },
            { icon: Lock,        label: 'End-to-End Private',  desc: 'Data stays in browser' },
            { icon: Eye,         label: 'ZK Proofs',           desc: 'Prove without revealing' },
            { icon: Zap,         label: 'On-Chain NFT Pass',   desc: 'Stellar / Soroban' },
          ].map(({ icon: Icon, label, desc }) => (
            <div key={label} className="text-center p-4">
              <div className="w-10 h-10 rounded-[8px] bg-[#FFF0E6] flex items-center justify-center mx-auto mb-3">
                <Icon className="w-5 h-5 text-[#FF8C42]" />
              </div>
              <div className="font-semibold text-sm text-[#111827]">{label}</div>
              <div className="text-xs text-[#9CA3AF] mt-1">{desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── How It Works ────────────────────────────────────────────────────── */}
      <section id="how-it-works" className="py-24 px-6">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-4 text-[#111827]">How StellarPass Works</h2>
          <p className="text-[#6B7280] text-center mb-16 max-w-xl mx-auto">
            A fully client-side pipeline — from ID scan to ZK proof — zero server involvement.
          </p>

          <div className="space-y-6">
            {[
              {
                step: '01', icon: ScanLine, title: 'Scan Your ID (In Browser)',
                desc: 'Tesseract.js runs OCR on your passport / licence. ZXing decodes PDF417 barcodes. Your name, DOB, and ID number are extracted locally and stored only in memory.',
                tag: 'Tesseract.js · ZXing', accent: 'text-[#FF8C42]', bg: 'bg-[#FFF0E6]',
              },
              {
                step: '02', icon: Camera, title: 'Selfie Face Match (In Browser)',
                desc: 'face-api.js compares your selfie against the ID photo using face descriptor vectors. The comparison score is computed locally. No image leaves your tab.',
                tag: 'face-api.js', accent: 'text-[#3B82F6]', bg: 'bg-[#EFF6FF]',
              },
              {
                step: '03', icon: Fingerprint, title: 'Liveness Check (In Browser)',
                desc: 'MediaPipe Face Landmarker guides you through blink and head-turn challenges. Landmark coordinates never leave your browser.',
                tag: 'MediaPipe', accent: 'text-[#8B5CF6]', bg: 'bg-[#F5F3FF]',
              },
              {
                step: '04', icon: Cpu, title: 'ZK Proof Generation (In Browser)',
                desc: 'snarkjs generates a Groth16 zero-knowledge proof. Private inputs (name, DOB, ID number) are hashed then discarded. The proof proves: valid KYC, country, age — without revealing any personal data.',
                tag: 'Circom · snarkjs', accent: 'text-[#22C55E]', bg: 'bg-[#DCFCE7]',
              },
              {
                step: '05', icon: Zap, title: 'Mint NFT Pass (On-Chain)',
                desc: 'Your ZK proof + nullifier are submitted to a Soroban contract on Stellar. An NFT pass is minted. Biodata is NEVER on-chain.',
                tag: 'Soroban · Stellar', accent: 'text-[#F59E0B]', bg: 'bg-[#FEF3C7]',
              },
            ].map(({ step, icon: Icon, title, desc, tag, accent, bg }) => (
              <div key={step} className="flex gap-6 p-6 rounded-[14px] bg-white border border-[#E8E5DF] shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
                <div className="shrink-0 flex flex-col items-center gap-2">
                  <span className={`text-3xl font-black ${accent}`}>{step}</span>
                  <div className={`w-8 h-8 rounded-[8px] ${bg} flex items-center justify-center`}>
                    <Icon className={`w-4 h-4 ${accent}`} />
                  </div>
                </div>
                <div>
                  <h3 className="font-bold text-lg text-[#111827] mb-1">{title}</h3>
                  <p className="text-[#6B7280] leading-relaxed text-sm">{desc}</p>
                  <span className={`inline-block mt-2 text-xs font-mono px-2 py-0.5 rounded-[6px] ${bg} ${accent}`}>
                    {tag}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Privacy Guarantee ───────────────────────────────────────────────── */}
      <section className="py-24 px-6 bg-white border-y border-[#E8E5DF]">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12 text-[#111827]">The Privacy Guarantee</h2>
          <div className="grid md:grid-cols-2 gap-6">
            {[
              {
                title: 'Stays in your browser',
                items: ['Full name', 'Date of birth', 'ID / passport number', 'Country of issue', 'ID photo', 'Selfie image', 'Face match score', 'Liveness score', 'Merkle tree (locally built)'],
                accent: 'text-[#22C55E]',
                border: 'border-[#22C55E]/20',
              },
              {
                title: 'Stored on Stellar (public)',
                items: ['NFT pass ID', 'Your Stellar wallet address', 'Merkle root (no leaf data)', 'Spent nullifier hash', 'ZK proof bytes (no biodata)', 'Mint timestamp', 'Country code (integer claim)', 'Age upper bound'],
                accent: 'text-[#3B82F6]',
                border: 'border-[#3B82F6]/20',
              },
            ].map(({ title, items, accent, border }) => (
              <div key={title} className={`bg-white rounded-[14px] border ${border} shadow-[0_1px_4px_rgba(0,0,0,0.05)] p-6`}>
                <h3 className={`font-bold text-lg mb-4 ${accent}`}>{title}</h3>
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li key={item} className="flex items-center gap-2 text-[#6B7280] text-sm">
                      <CheckCircle className="w-4 h-4 text-[#22C55E] shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ─────────────────────────────────────────────────────────────── */}
      <section className="py-24 px-6">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-4xl font-black mb-4 text-[#111827]">Ready to verify?</h2>
          <p className="text-[#6B7280] mb-8">Takes ~2 minutes. Your data never leaves your browser.</p>
          <Link
            href="/kyc"
            className="inline-flex items-center gap-2 px-10 py-5 rounded-[12px] bg-[#111827] hover:bg-[#1f2937] text-white font-bold text-xl transition-all duration-150 active:scale-[0.98] shadow-[0_2px_8px_rgba(0,0,0,0.10)]"
          >
            Start KYC Verification <ArrowRight className="w-6 h-6" />
          </Link>
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      <footer className="border-t border-[#E8E5DF] py-8 px-6 bg-white">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-[#9CA3AF]">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#FF8C42]" />
            <span>StellarPass — Privacy-First ZK KYC</span>
          </div>
          <div>Built on Stellar · Powered by Soroban · ZK via Circom + snarkjs</div>
        </div>
      </footer>
    </main>
  );
}
