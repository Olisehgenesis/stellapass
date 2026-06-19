// ─────────────────────────────────────────────────────────────────────────────
// Stellar / Soroban blockchain interactions
//
// PRIVACY NOTE: Only ZK proof bytes (BN254) + public inputs are sent on-chain.
//               No personal data (name, DOB, ID number) is ever submitted.
//
// Contract: StellarPassContract
//   mint_pass(proof_a: BytesN<64>, proof_b: BytesN<128>, proof_c: BytesN<64>,
//             public_inputs: Vec<U256>, stellar_address: Address)
//
// Protocol 25/26 required: BN254 pairing_check host function (CAP-0074)
// ─────────────────────────────────────────────────────────────────────────────

import type { ZKProofResult, NFTPassMetadata } from '@/types/kyc';

export function normalizeFreighterSignedTransaction(
  value: string | { signedTxXdr?: string; error?: string } | undefined | null,
): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    if (typeof value.signedTxXdr === 'string' && value.signedTxXdr.trim()) {
      return value.signedTxXdr;
    }
    if (typeof value.error === 'string' && value.error.trim()) {
      throw new Error(`Freighter signing failed: ${value.error}`);
    }
  }
  throw new Error('Freighter returned an empty signed transaction');
}

export function isRecoverableConfirmationError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /union switch|bad union switch/i.test(message);
}

export const STELLAR_NETWORK    = process.env.NEXT_PUBLIC_STELLAR_NETWORK  ?? 'testnet';
export const SOROBAN_RPC_URL    = typeof window !== 'undefined'
  ? '/api/stellar/rpc'
  : (STELLAR_NETWORK === 'mainnet'
      ? 'https://mainnet.stellar.validationcloud.io/v1/soroban/rpc'
      : 'https://soroban-testnet.stellar.org');
const PLACEHOLDER_CONTRACT_ID = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const DEFAULT_CONTRACT_ID = 'CD4V3GIYSJ3DELP2GDTRVT7DIHUGPSA5DFZETHYF3WDYD3TQGEXDKUCX';
export const CONTRACT_ID = resolveContractId(process.env.NEXT_PUBLIC_CONTRACT_ID ?? DEFAULT_CONTRACT_ID);
export const NETWORK_PASSPHRASE = STELLAR_NETWORK === 'mainnet'
  ? 'Public Global Stellar Network ; September 2015'
  : 'Test SDF Network ; September 2015';

export function resolveContractId(contractId: string | undefined): string {
  const value = (contractId ?? '').trim();

  if (!value) {
    throw new Error('Missing NEXT_PUBLIC_CONTRACT_ID. Set it to your deployed Soroban contract ID before minting.');
  }

  if (value === PLACEHOLDER_CONTRACT_ID) {
    throw new Error('NEXT_PUBLIC_CONTRACT_ID is still using the placeholder contract ID. Set it to your deployed Soroban contract ID.');
  }

  if (!/^[A-Z2-7]{56}$/.test(value)) {
    throw new Error(`NEXT_PUBLIC_CONTRACT_ID does not look like a valid Stellar contract ID: ${value}`);
  }

  return value;
}

// ─── Wallet connection ───────────────────────────────────────────────────────

export async function connectFreighter(): Promise<string> {
  const fw = await import('@stellar/freighter-api');
  if (!await fw.isConnected()) {
    throw new Error(
      'Freighter wallet not installed. ' +
      'Add the Freighter browser extension and reload.',
    );
  }
  // Freighter v2: requestAccess() returns { address: string } | { error: string }
  const result = await (fw as unknown as {
    requestAccess: () => Promise<{ address?: string; error?: string }>;
  }).requestAccess();
  if (result.error || !result.address) throw new Error(`Freighter: ${result.error ?? 'no address'}`);
  return result.address;
}

export async function getConnectedAddress(): Promise<string | null> {
  try {
    const fw = await import('@stellar/freighter-api');
    if (!await fw.isConnected()) return null;
    const result = await (fw as unknown as {
      requestAccess: () => Promise<{ address?: string; error?: string }>;
    }).requestAccess();
    return result.address ?? null;
  } catch {
    return null;
  }
}

// ─── On-chain address hashing (for ZK public input) ─────────────────────────

export async function hashStellarAddress(address: string): Promise<bigint> {
  const { loadPoseidon } = await import('./poseidon');
  const poseidon = await loadPoseidon();
  const bytes    = new TextEncoder().encode(address.slice(0, 31));
  const field    = [...bytes].reduce((acc, b) => acc * 256n + BigInt(b), 0n);
  return poseidon.F.toObject(poseidon([field]));
}

// ─── Mint ZK Pass (on-chain Groth16 verification) ────────────────────────────

/**
 * Submit ZK proof to the StellarPass Soroban contract.
 *
 * Passes:
 *   proof_a: BytesN<64>         ← G1 point (BN254 big-endian)
 *   proof_b: BytesN<128>        ← G2 point (BN254 big-endian)
 *   proof_c: BytesN<64>         ← G1 point (BN254 big-endian)
 *   public_inputs: Vec<U256>    ← [merkle_root, nullifier_hash, addr_hash, country, age]
 *   stellar_address: Address    ← owner (must sign)
 *
 * The contract calls env.crypto().bn254().pairing_check() for real on-chain
 * Groth16 verification (Protocol 25 BN254 host function, CAP-0074).
 */
export async function mintZKPass(
  zkProof:         ZKProofResult,
  stellarAddress:  string,
): Promise<NFTPassMetadata> {
  const fw  = await import('@stellar/freighter-api');
  const sdk = await import('@stellar/stellar-sdk');
  const {
    SorobanRpc, Contract, TransactionBuilder, BASE_FEE,
    xdr, nativeToScVal, Address, Transaction,
  } = sdk;

  if (!zkProof.proofABytes || !zkProof.proofBBytes || !zkProof.proofCBytes) {
    throw new Error(
      'Proof is missing BN254 byte arrays. ' +
      'Re-run generateKYCProof — it must produce proofABytes/proofBBytes/proofCBytes.',
    );
  }

  const server   = new SorobanRpc.Server(SOROBAN_RPC_URL, { allowHttp: STELLAR_NETWORK !== 'mainnet' });
  const account  = await server.getAccount(stellarAddress);
  const contract = new Contract(CONTRACT_ID);

  // Encode public inputs as Vec<U256>
  // Order must match circuit + contract IDX_* constants:
  // [0] merkle_root, [1] nullifier_hash, [2] addr_hash, [3] country, [4] age_bound
  const publicInputsXdr = zkProof.publicInputs.map((s) =>
    nativeToScVal(BigInt(s), { type: 'u256' }),
  );

  const tx = new TransactionBuilder(account, {
    fee:               BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      contract.call(
        'mint_pass',
        // proof_a: BytesN<64>
        xdr.ScVal.scvBytes(Buffer.from(zkProof.proofABytes)),
        // proof_b: BytesN<128>
        xdr.ScVal.scvBytes(Buffer.from(zkProof.proofBBytes)),
        // proof_c: BytesN<64>
        xdr.ScVal.scvBytes(Buffer.from(zkProof.proofCBytes)),
        // public_inputs: Vec<U256>
        xdr.ScVal.scvVec(publicInputsXdr),
        // stellar_address: Address
        new Address(stellarAddress).toScVal(),
      ),
    )
    .setTimeout(30)
    .build();

  const simResult = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(simResult)) {
    throw new Error(`Soroban simulation failed: ${simResult.error}`);
  }

  const prepared = SorobanRpc.assembleTransaction(tx, simResult).build();

  const signResult = await fw.signTransaction(prepared.toXDR(), {
    networkPassphrase: NETWORK_PASSPHRASE,
  });
  const signedTxXdr = normalizeFreighterSignedTransaction(signResult as string | { signedTxXdr?: string; error?: string });

  const signed = new Transaction(signedTxXdr, NETWORK_PASSPHRASE);
  const send   = await server.sendTransaction(signed);

  if (send.status === 'ERROR') {
    throw new Error(`Transaction rejected: ${JSON.stringify(send.errorResult)}`);
  }

  // Poll for confirmation (max 30 s). Some SDK versions can throw a parser
  // error even when the transaction already reached the network successfully.
  let confirmed = false;
  try {
    let result = await server.getTransaction(send.hash);
    for (let i = 0; i < 15 && result.status === 'NOT_FOUND'; i++) {
      await delay(2000);
      result = await server.getTransaction(send.hash);
    }
    confirmed = result.status === 'SUCCESS';
  } catch (error) {
    if (!isRecoverableConfirmationError(error)) {
      throw error;
    }
    console.warn('[stellar] confirmation lookup hit a recoverable SDK parser issue; proceeding with submitted tx hash', error);
  }

  if (!confirmed && send.hash) {
    console.warn('[stellar] transaction submitted but confirmation status could not be verified; continuing with tx hash', send.hash);
  }

  // Extract country_claim and age_upper_bound from public inputs
  const countryClaim   = Number(BigInt(zkProof.publicInputs[3] ?? '0'));
  const ageUpperBound  = Number(BigInt(zkProof.publicInputs[4] ?? '0'));

  return {
    passId:       send.hash.slice(0, 16),
    owner:        stellarAddress,
    mintedAt:     Date.now(),
    merkleRoot:   zkProof.merkleRoot,
    countryClaim,
    ageUpperBound,
    txHash:       send.hash,
  };
}

// ─── Admin: set verification key ─────────────────────────────────────────────

/**
 * Upload the Groth16 verification key to the contract.
 * Must be called once by admin after running `circuits/setup.sh`.
 */
export async function setVerificationKey(
  vkBytes: {
    alphaG1:  Uint8Array;
    betaG2:   Uint8Array;
    gammaG2:  Uint8Array;
    deltaG2:  Uint8Array;
    gammaAbc: Uint8Array[];
  },
  adminAddress: string,
): Promise<string> {
  const fw  = await import('@stellar/freighter-api');
  const sdk = await import('@stellar/stellar-sdk');
  const {
    SorobanRpc, Contract, TransactionBuilder, BASE_FEE,
    xdr, Address, Transaction,
  } = sdk;

  const server   = new SorobanRpc.Server(SOROBAN_RPC_URL, { allowHttp: STELLAR_NETWORK !== 'mainnet' });
  const account  = await server.getAccount(adminAddress);
  const contract = new Contract(CONTRACT_ID);

  const gammaAbcXdr = vkBytes.gammaAbc.map((b) => xdr.ScVal.scvBytes(Buffer.from(b)));

  const tx = new TransactionBuilder(account, {
    fee:               BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      contract.call(
        'set_vk',
        xdr.ScVal.scvBytes(Buffer.from(vkBytes.alphaG1)),
        xdr.ScVal.scvBytes(Buffer.from(vkBytes.betaG2)),
        xdr.ScVal.scvBytes(Buffer.from(vkBytes.gammaG2)),
        xdr.ScVal.scvBytes(Buffer.from(vkBytes.deltaG2)),
        xdr.ScVal.scvVec(gammaAbcXdr),
      ),
    )
    .setTimeout(30)
    .build();

  const simResult = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(simResult)) {
    throw new Error(`set_vk simulation failed: ${simResult.error}`);
  }

  const prepared = SorobanRpc.assembleTransaction(tx, simResult).build();
  const signResult = await fw.signTransaction(prepared.toXDR(), { networkPassphrase: NETWORK_PASSPHRASE });
  const signedTxXdr = normalizeFreighterSignedTransaction(signResult as string | { signedTxXdr?: string; error?: string });

  const signed = new Transaction(signedTxXdr, NETWORK_PASSPHRASE);
  const send   = await server.sendTransaction(signed);
  return send.hash;
}

// ─── Read-only queries ───────────────────────────────────────────────────────

export async function checkHasPass(stellarAddress: string): Promise<boolean> {
  try {
    const { SorobanRpc, Contract, Address } = await import('@stellar/stellar-sdk');
    const server   = new SorobanRpc.Server(SOROBAN_RPC_URL, { allowHttp: STELLAR_NETWORK !== 'mainnet' });
    const contract = new Contract(CONTRACT_ID);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sim = await (server.simulateTransaction as any)({ operations: [contract.call('has_pass', new Address(stellarAddress).toScVal())] });
    return !SorobanRpc.Api.isSimulationError(sim);
  } catch {
    return false;
  }
}

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
