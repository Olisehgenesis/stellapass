# StellarPass — Fully Client-Side ZK KYC

> **Privacy-first identity verification. All KYC processing happens in your browser. No personal data is stored on any server. Only a ZK proof + NFT pass metadata go on-chain.**

---

## Architecture

```
Browser (Next.js)
  │
  ├─ Step 1: ID scan      → Tesseract.js OCR + ZXing barcode   (in browser)
  ├─ Step 2: Selfie       → face-api.js face match              (in browser)
  ├─ Step 3: Liveness     → MediaPipe Face Landmarker           (in browser)
  ├─ Step 4: Decision     → score thresholds                    (in browser)
  ├─ Step 5: ZK proof     → snarkjs Groth16 (Circom circuit)    (in browser)
  └─ Step 6: Mint pass    → Soroban contract on Stellar         (on-chain)
                                    │
                         Only stored on-chain:
                           • NFT pass metadata
                           • Spent nullifier hash
                           • Merkle root (leaves are local)
                           • ZK proof bytes
                         
                         NEVER stored anywhere:
                           • Name, DOB, ID number
                           • Passport / ID photo
                           • Selfie image
                           • Face descriptors
```

---

## Tech Stack

| Component        | Technology                        | Location         |
|------------------|-----------------------------------|------------------|
| Frontend         | Next.js 14 + TypeScript + Tailwind | Browser only     |
| OCR              | Tesseract.js                      | Browser          |
| Barcode          | @zxing/library (PDF417)           | Browser          |
| Face match       | face-api.js                       | Browser          |
| Liveness         | MediaPipe Face Landmarker         | Browser          |
| ZK circuit       | Circom 2 (Groth16 / BN254)        | Compiled to WASM |
| Proof generation | snarkjs                           | Browser          |
| Smart contract   | Soroban (Rust)                    | Stellar chain    |
| Database         | **NONE**                          | —                |

---

## Project Structure

```
stellaPass/
├── frontend/                   # Next.js app (all KYC logic in browser)
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx            # Landing page
│   │   ├── kyc/page.tsx        # KYC flow
│   │   └── dashboard/page.tsx  # Pass status dashboard
│   ├── components/
│   │   ├── IDScanner.tsx       # OCR + barcode (Tesseract.js + ZXing)
│   │   ├── SelfieCapture.tsx   # Face match (face-api.js)
│   │   ├── LivenessCheck.tsx   # Liveness (MediaPipe)
│   │   ├── ZKProofGenerator.tsx # Proof + mint (snarkjs + Soroban)
│   │   ├── KYCFlow.tsx         # Orchestrator
│   │   └── ui/                 # Button, Card, StepIndicator, Badge
│   ├── lib/
│   │   ├── merkleTree.ts       # Client-side Poseidon Merkle tree
│   │   ├── zkProof.ts          # snarkjs Groth16 wrapper
│   │   ├── stellar.ts          # Soroban contract interactions
│   │   └── parsers.ts          # MRZ / AAMVA / generic ID text parsers
│   ├── types/kyc.ts            # All TypeScript types
│   ├── public/
│   │   ├── models/             # face-api.js weights (run setup:models)
│   │   └── circuits/           # Compiled Circom output (run circuits/setup.sh)
│   └── scripts/download-models.js
│
├── circuits/
│   ├── kyc_verifier.circom     # Groth16 KYC circuit
│   ├── package.json            # circomlib dependency
│   └── setup.sh                # Compile + trusted setup script
│
└── contracts/
    ├── Cargo.toml              # Workspace
    ├── deploy.sh               # Deploy + initialise script
    └── stellar_pass/
        ├── Cargo.toml
        └── src/
            ├── lib.rs          # StellarPass Soroban contract
            └── test.rs         # Unit tests
```

---

## Quick Start

### 1. Install frontend dependencies

```bash
cd frontend
npm install
```

### 2. Download face-api.js models

```bash
npm run setup:models
# Downloads ~6 MB of model weights to public/models/
```

### 3. Compile the ZK circuit

```bash
# Prerequisites: circom 2.x and snarkjs installed globally
# Install circom: https://docs.circom.io/getting-started/installation/
# Install snarkjs: npm i -g snarkjs

cd circuits
npm install        # installs circomlib
bash setup.sh      # compiles circuit + trusted setup + copies to public/circuits/
```

> **Note:** `setup.sh` downloads the Powers of Tau file (~750 MB) from Hermez.  
> For production, use a multi-party trusted setup ceremony.

### 4. Deploy the Soroban contract

```bash
# Prerequisites: stellar CLI + soroban installed
# Install: https://developers.stellar.org/docs/tools/developer-tools/cli/install-cli

cd contracts
cargo test                  # run unit tests
bash deploy.sh              # deploys to testnet and prints CONTRACT_ID
```

### 5. Configure environment

```bash
cd frontend
cp .env.local.example .env.local
# Edit .env.local:
#   NEXT_PUBLIC_CONTRACT_ID=C...   ← paste from deploy.sh output
#   NEXT_PUBLIC_STELLAR_NETWORK=testnet
```

### 6. Run the app

```bash
cd frontend
npm run dev
# Open http://localhost:3000
```

---

## ZK Circuit

**File:** `circuits/kyc_verifier.circom`

**Private inputs** (never revealed):
- `user_id` — random UUID encoded as field element
- `country`, `dob_year`, `dob_month`, `dob_day` — from ID document
- `stellar_address` — wallet address
- `secret` — random 31-byte value
- `leaf_index`, `merkle_path[20]`, `merkle_path_indices[20]`

**Public inputs** (go on-chain):
- `merkle_root` — Poseidon root of local Merkle tree
- `nullifier_hash` — H(H(user_id, secret)) — double-spend prevention
- `stellar_address_hash` — H(stellar_address)
- `country_claim` — integer country code (e.g. UGA = 1)
- `age_upper_bound` — max birth year (e.g. 2003 proves age ≥ 21)

**Constraints checked:**
1. Nullifier correctly derived from `user_id` + `secret`
2. Leaf = Poseidon(user_id, country, dob_year, dob_month, dob_day, stellar_address, secret)
3. Leaf is in the Merkle tree at `leaf_index`
4. `country == country_claim`
5. `dob_year ≤ age_upper_bound`
6. `stellar_address_hash == H(stellar_address)`

---

## Smart Contract

**File:** `contracts/stellar_pass/src/lib.rs`

### Functions

| Function | Description |
|---|---|
| `initialize(admin)` | One-time setup |
| `mint_pass(proof, nullifier, nullifier_hash, address, merkle_root, country_claim, age_upper_bound)` | Verify proof + mint NFT pass |
| `has_pass(owner)` | Check if address holds a pass |
| `get_pass(pass_id)` | Get pass metadata |
| `is_nullifier_spent(nullifier_hash)` | Double-spend check |
| `get_merkle_root()` | Read stored root |
| `total_passes()` | Count minted passes |
| `revoke_pass(pass_id)` | Admin: revoke a pass |

### On-chain storage (no personal data)

```rust
PassMetadata {
    pass_id:          u64,
    owner:            Address,     // Stellar G... address
    minted_at:        u64,         // Unix timestamp
    merkle_root:      BytesN<32>,  // public, leaves are local
    country_claim:    u32,         // integer code
    age_upper_bound:  u32,         // max birth year
}
```

---

## Privacy Model

| Data | Stays in browser | Goes on-chain |
|------|:---:|:---:|
| Full name | ✅ | ✗ |
| Date of birth | ✅ | ✗ |
| ID number | ✅ | ✗ |
| ID/passport photo | ✅ | ✗ |
| Selfie | ✅ | ✗ |
| Face match score | ✅ | ✗ |
| Liveness score | ✅ | ✗ |
| Merkle tree leaves | ✅ | ✗ |
| ZK proof bytes | — | ✅ |
| Nullifier hash | — | ✅ |
| Merkle root | — | ✅ |
| NFT pass metadata | — | ✅ |
| Wallet address | — | ✅ |

---

## Security Notes

1. **Trusted Setup:** The included `setup.sh` generates a development zkey. For production, run a multi-party ceremony (e.g. using [snarkjs MPC](https://github.com/iden3/snarkjs#7-prepare-phase-2)).

2. **Proof Verification:** The Soroban contract currently validates proof byte length as a structural check. For production, integrate a Soroban-compatible BN254 Groth16 verifier.

3. **Merkle Tree:** The Merkle tree is local to each user's browser session. The Merkle root is single-user (one leaf). For a shared registry, a server-side accumulator would be needed — but this breaks the privacy model. The current design is privacy-first: each user proves their own leaf.

4. **Secret Security:** The `secret` is generated with `crypto.getRandomValues()` and held only in React state for the duration of the proof generation. It is discarded after the ZK proof is produced.

---

## Licence

MIT
