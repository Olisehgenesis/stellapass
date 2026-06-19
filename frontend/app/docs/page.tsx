'use client';

import { ArrowRight, BookOpen, Blocks, Cpu, Shield, Plug, Code2, Server, Wallet } from 'lucide-react';

const sections = [
  {
    title: 'What StellarPass gives builders',
    body: 'StellarPass is a privacy-first identity layer for Stellar/Soroban. Developers can use it as a drop-in KYC gate, a proof-backed eligibility system, or a reusable wallet-verified identity primitive.',
    icon: Shield,
  },
  {
    title: 'Contract-first integration',
    body: 'The Soroban contract stores only public proof artifacts and pass metadata. Your app can verify eligibility without ever receiving raw identity data.',
    icon: Blocks,
  },
  {
    title: 'API and frontend hooks',
    body: 'The app ships with wallet auth, KYC attestation endpoints, and a same-origin RPC proxy so you can plug into the flow without dealing with browser CORS issues.',
    icon: Plug,
  },
];

const contractMethods = [
  { name: 'initialize(admin)', desc: 'Bootstraps the contract and sets the admin address.' },
  { name: 'mint_pass(...proof, nullifier, merkle_root, country_claim, age_upper_bound)', desc: 'Verifies a proof and mints a pass NFT for the wallet address.' },
  { name: 'has_pass(owner)', desc: 'Checks if a wallet already owns a pass.' },
  { name: 'get_pass(pass_id)', desc: 'Reads the pass metadata for a specific token.' },
  { name: 'is_nullifier_spent(nullifier_hash)', desc: 'Prevents double-spending/replay.' },
  { name: 'get_merkle_root()', desc: 'Returns the current public Merkle root used by the proof.' },
];

const apiEndpoints = [
  { path: '/api/auth/challenge', desc: 'Issues a wallet-auth challenge for Stellar wallet sign-in.' },
  { path: '/api/auth/verify', desc: 'Verifies the signature and creates the session cookie.' },
  { path: '/api/auth/me', desc: 'Returns the current authenticated wallet address from the session.' },
  { path: '/api/kyc/scan-id', desc: 'Accepts ID images and returns OCR-backed attestation data.' },
  { path: '/api/kyc/face-match', desc: 'Runs the browser-side face-match step and returns an attestation.' },
  { path: '/api/kyc/liveness', desc: 'Runs the liveness attestation flow.' },
  { path: '/api/stellar/rpc', desc: 'Same-origin Soroban RPC proxy to avoid browser CORS issues.' },
];

const envVars = [
  'NEXT_PUBLIC_CONTRACT_ID',
  'NEXT_PUBLIC_STELLAR_NETWORK',
  'ATTESTATION_SECRET',
  'OCR_SPACE_API_KEY',
];

export default function DocsPage() {
  return (
    <main className="min-h-screen bg-[#FDFCF9] text-[#111827]">
      <section className="px-6 py-20 md:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <div className="rounded-[24px] border border-[#E8E5DF] bg-white p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)] md:p-12">
            <div className="flex items-center gap-3 text-[#FF8C42]">
              <BookOpen className="h-6 w-6" />
              <p className="text-sm font-semibold uppercase tracking-[0.2em]">Developer docs</p>
            </div>
            <h1 className="mt-4 text-4xl font-black tracking-tight text-[#111827] md:text-5xl">
              Build with StellarPass
            </h1>
            <p className="mt-5 max-w-3xl text-lg leading-8 text-[#6B7280]">
              StellarPass combines wallet auth, private browser-side KYC checks, zero-knowledge proofs, and Soroban smart contracts into a reusable identity primitive.
              This guide shows how to plug your own app into the contract and the existing APIs.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#contracts" className="inline-flex items-center gap-2 rounded-[10px] bg-[#111827] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1f2937]">
                Contract reference <ArrowRight className="h-4 w-4" />
              </a>
              <a href="#integrations" className="inline-flex items-center gap-2 rounded-[10px] border border-[#E8E5DF] px-5 py-3 text-sm font-semibold text-[#374151] transition hover:bg-[#F9F8F5]">
                Integration guide <Code2 className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {sections.map(({ title, body, icon: Icon }) => (
              <div key={title} className="rounded-[18px] border border-[#E8E5DF] bg-white p-6 shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
                <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF0E6] text-[#FF8C42]">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-lg font-semibold text-[#111827]">{title}</h2>
                <p className="mt-2 text-sm leading-7 text-[#6B7280]">{body}</p>
              </div>
            ))}
          </div>

          <section id="contracts" className="mt-10 rounded-[24px] border border-[#E8E5DF] bg-white p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
            <div className="flex items-center gap-2 text-[#FF8C42]">
              <Blocks className="h-5 w-5" />
              <h2 className="text-2xl font-bold text-[#111827]">Contract surface</h2>
            </div>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-[#6B7280]">
              The contract stores only the public artifacts required for proof-backed eligibility. Any app can verify those artifacts and decide whether to unlock features.
            </p>
            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              {contractMethods.map((method) => (
                <div key={method.name} className="rounded-[16px] border border-[#F0ECE6] bg-[#FCFBF8] p-4">
                  <p className="font-mono text-sm font-semibold text-[#111827]">{method.name}</p>
                  <p className="mt-2 text-sm leading-7 text-[#6B7280]">{method.desc}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="integrations" className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-[24px] border border-[#E8E5DF] bg-white p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
              <div className="flex items-center gap-2 text-[#FF8C42]">
                <Wallet className="h-5 w-5" />
                <h2 className="text-2xl font-bold text-[#111827]">Integration flow</h2>
              </div>
              <ol className="mt-6 space-y-4 text-sm leading-7 text-[#6B7280]">
                <li>1. Connect a Stellar wallet and authenticate the user with the built-in challenge/verify flow.</li>
                <li>2. Run the browser-side KYC steps or reuse the attestation endpoints to collect proof claims.</li>
                <li>3. Submit the resulting proof and public inputs to the Soroban contract via the RPC proxy or your own backend.</li>
                <li>4. Read the minted pass metadata and unlock features in your app.</li>
              </ol>
              <pre className="mt-6 overflow-x-auto rounded-[16px] bg-[#111827] p-4 text-sm text-[#F9FAFB]">
{`// Example flow
const wallet = await connectWallet();
const proof = await generateProof();
const tx = await submitToContract({
  proof,
  nullifierHash: proof.nullifierHash,
  merkleRoot: proof.merkleRoot,
  countryClaim: proof.countryClaim,
  ageUpperBound: proof.ageUpperBound,
});
`}
              </pre>
            </div>

            <div className="rounded-[24px] border border-[#E8E5DF] bg-white p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
              <div className="flex items-center gap-2 text-[#FF8C42]">
                <Server className="h-5 w-5" />
                <h2 className="text-2xl font-bold text-[#111827]">Available endpoints</h2>
              </div>
              <div className="mt-6 space-y-3">
                {apiEndpoints.map((endpoint) => (
                  <div key={endpoint.path} className="rounded-[14px] border border-[#F0ECE6] bg-[#FCFBF8] p-3">
                    <p className="font-mono text-sm font-semibold text-[#111827]">{endpoint.path}</p>
                    <p className="mt-1 text-sm leading-6 text-[#6B7280]">{endpoint.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="mt-10 rounded-[24px] border border-[#E8E5DF] bg-white p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
            <div className="flex items-center gap-2 text-[#FF8C42]">
              <Cpu className="h-5 w-5" />
              <h2 className="text-2xl font-bold text-[#111827]">Environment and deployment</h2>
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
              <div>
                <p className="text-sm leading-7 text-[#6B7280]">
                  Configure the contract address, desired network, and attestation secret before deploying your app. The current app uses a same-origin RPC proxy to keep browser calls working on Vercel.
                </p>
                <div className="mt-4 space-y-2">
                  {envVars.map((env) => (
                    <div key={env} className="rounded-[12px] border border-[#F0ECE6] bg-[#FCFBF8] px-3 py-2 text-sm font-mono text-[#111827]">
                      {env}
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <pre className="overflow-x-auto rounded-[16px] bg-[#111827] p-4 text-sm text-[#F9FAFB]">
{`# Example env
NEXT_PUBLIC_CONTRACT_ID=C...
NEXT_PUBLIC_STELLAR_NETWORK=testnet
ATTESTATION_SECRET=replace-me
OCR_SPACE_API_KEY=optional
`}
                </pre>
              </div>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
