//! StellarPass — Soroban smart contract
//!
//! Performs REAL on-chain Groth16 verification using the BN254 host functions
//! introduced in Protocol 25 (X-Ray) and made cheaper in Protocol 26 (Yardstick).
//!
//! Stores ONLY:
//!   • NFT pass metadata (pass_id, owner, minted_at, merkle_root, claims)
//!   • Spent nullifier hashes (double-spend prevention)
//!   • Groth16 verification key (set by admin once after circuit setup)
//!
//! Does NOT store ANY personal data (name, DOB, ID number, selfie, etc.)
//!
//! ZK verification flow (on-chain):
//!   1. Reconstruct vk_x = gamma_abc[0] + Σ(public_inputs[i] * gamma_abc[i+1])
//!   2. Pairing check: e(-A, B) * e(alpha, beta) * e(vk_x, gamma) * e(C, delta) == 1
//!   3. Extract nullifier_hash from public_inputs and check not-spent
//!   4. Mint NFT pass on success
//!
//! Public inputs layout (must match circuit declaration order):
//!   [0] merkle_root
//!   [1] nullifier_hash
//!   [2] stellar_address_hash
//!   [3] country_claim
//!   [4] age_upper_bound

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype,
    Address, BytesN, Env, Symbol, Vec, U256,
    log,
};

#[cfg(feature = "bn254")]
use soroban_sdk::crypto::bn254::{Bn254Fr, Bn254G1Affine, Bn254G2Affine};

// ─── Storage key prefixes ────────────────────────────────────────────────────

const KEY_NEXT_ID:  &str = "next_id";
const KEY_ADMIN:    &str = "admin";
const KEY_VK:       &str = "vk";
const SPENT_PREFIX: &str = "spent";
const PASS_PREFIX:  &str = "pass";
const OWNER_PREFIX: &str = "owner";

/// Public inputs layout — MUST match the Circom circuit declaration order.
const IDX_MERKLE_ROOT:   u32 = 0;
const IDX_NULLIFIER_HASH: u32 = 1;
const IDX_ADDR_HASH:     u32 = 2;
const IDX_COUNTRY:       u32 = 3;
const IDX_AGE_BOUND:     u32 = 4;
const NUM_PUBLIC_INPUTS:  u32 = 5;

// ─── Data types ──────────────────────────────────────────────────────────────

/// Groth16 verification key stored in contract storage.
/// Set once by admin after the Circom trusted setup completes.
/// G1 points = 64 bytes (BN254 uncompressed big-endian).
/// G2 points = 128 bytes (BN254 Fp2 uncompressed big-endian).
#[contracttype]
#[derive(Clone)]
pub struct VerificationKey {
    /// alpha in G1
    pub alpha_g1:  BytesN<64>,
    /// beta in G2
    pub beta_g2:   BytesN<128>,
    /// gamma in G2
    pub gamma_g2:  BytesN<128>,
    /// delta in G2
    pub delta_g2:  BytesN<128>,
    /// IC (gamma_abc): [n_pub + 1] G1 points
    pub gamma_abc: Vec<BytesN<64>>,
}

/// On-chain NFT pass metadata — NO personal data.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PassMetadata {
    pub pass_id:         u64,
    pub owner:           Address,
    pub minted_at:       u64,
    /// Country claim integer (e.g. UGA = 1)
    pub country_claim:   u64,
    /// Max birth year (dob_year ≤ age_upper_bound proves age threshold)
    pub age_upper_bound: u64,
}

/// Error codes.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
pub enum PassError {
    NullifierAlreadySpent = 1,
    AlreadyHasPass        = 2,
    InvalidProof          = 3,
    Unauthorized          = 4,
    PassNotFound          = 5,
    VKNotSet              = 6,
    InvalidPublicInputs   = 7,
    ProofSystemUnavailable = 8,
}

// ─── Contract ────────────────────────────────────────────────────────────────

#[contract]
pub struct StellarPassContract;

#[contractimpl]
impl StellarPassContract {

    // ── Initialisation ───────────────────────────────────────────────────────

    /// Initialise the contract once. Must be called by the deployer.
    pub fn initialize(env: Env, admin: Address) {
        admin.require_auth();
        env.storage().instance().set(&Symbol::new(&env, KEY_ADMIN), &admin);
        env.storage().instance().set(&Symbol::new(&env, KEY_NEXT_ID), &0u64);
    }

    // ── Admin: set verification key ──────────────────────────────────────────

    /// Set (or update) the Groth16 verification key.
    /// Must be called by admin after running `circuits/setup.sh`.
    /// gamma_abc has NUM_PUBLIC_INPUTS + 1 = 6 elements.
    pub fn set_vk(
        env:       Env,
        alpha_g1:  BytesN<64>,
        beta_g2:   BytesN<128>,
        gamma_g2:  BytesN<128>,
        delta_g2:  BytesN<128>,
        gamma_abc: Vec<BytesN<64>>,
    ) -> Result<(), PassError> {
        let admin_key = Symbol::new(&env, KEY_ADMIN);
        let admin: Address = env.storage()
            .instance()
            .get(&admin_key)
            .ok_or(PassError::Unauthorized)?;
        admin.require_auth();

        let vk = VerificationKey { alpha_g1, beta_g2, gamma_g2, delta_g2, gamma_abc };
        env.storage().instance().set(&Symbol::new(&env, KEY_VK), &vk);
        Ok(())
    }

    // ── Core: mint_pass ──────────────────────────────────────────────────────

    /// Mint a ZK KYC pass.
    ///
    /// Performs REAL on-chain Groth16 verification via BN254 pairing_check host fn.
    ///
    /// Parameters:
    ///   proof_a         — G1 proof point A (64 bytes, BN254 big-endian)
    ///   proof_b         — G2 proof point B (128 bytes, BN254 big-endian)
    ///   proof_c         — G1 proof point C (64 bytes, BN254 big-endian)
    ///   public_inputs   — [merkle_root, nullifier_hash, addr_hash, country, age_bound]
    ///   stellar_address — owner wallet (must sign this tx)
    pub fn mint_pass(
        env:             Env,
        proof_a:         BytesN<64>,
        proof_b:         BytesN<128>,
        proof_c:         BytesN<64>,
        public_inputs:   Vec<U256>,
        stellar_address: Address,
    ) -> Result<u64, PassError> {
        stellar_address.require_auth();

        // ── 1. Validate input count ─────────────────────────────────────────
        if public_inputs.len() != NUM_PUBLIC_INPUTS {
            return Err(PassError::InvalidPublicInputs);
        }

        // ── 2. Load verification key ────────────────────────────────────────
        let vk: VerificationKey = env.storage()
            .instance()
            .get(&Symbol::new(&env, KEY_VK))
            .ok_or(PassError::VKNotSet)?;

        // ── 3. On-chain Groth16 verification ────────────────────────────────
        let valid = verify_groth16(&env, &vk, proof_a, proof_b, proof_c, &public_inputs)?;
        if !valid {
            return Err(PassError::InvalidProof);
        }

        // ── 4. Extract nullifier_hash from public inputs ─────────────────────
        let nullifier_hash: BytesN<32> = u256_to_bytes32(
            &env,
            public_inputs.get(IDX_NULLIFIER_HASH).unwrap(),
        );

        // ── 5. Check nullifier not already spent ────────────────────────────
        let spent_key = (Symbol::new(&env, SPENT_PREFIX), nullifier_hash.clone());
        if env.storage().persistent().has(&spent_key) {
            return Err(PassError::NullifierAlreadySpent);
        }

        // ── 6. Check owner does not already have a pass ─────────────────────
        let owner_key = (Symbol::new(&env, OWNER_PREFIX), stellar_address.clone());
        if env.storage().persistent().has(&owner_key) {
            return Err(PassError::AlreadyHasPass);
        }

        // ── 7. Mark nullifier spent ─────────────────────────────────────────
        env.storage().persistent().set(&spent_key, &true);

        // ── 8. Mint pass ────────────────────────────────────────────────────
        let id_key  = Symbol::new(&env, KEY_NEXT_ID);
        let next_id: u64 = env.storage().instance().get(&id_key).unwrap_or(0u64) + 1;
        env.storage().instance().set(&id_key, &next_id);

        // Extract claims from public inputs
        let country_claim   = u256_to_u64(public_inputs.get(IDX_COUNTRY).unwrap());
        let age_upper_bound = u256_to_u64(public_inputs.get(IDX_AGE_BOUND).unwrap());

        let metadata = PassMetadata {
            pass_id: next_id,
            owner: stellar_address.clone(),
            minted_at: env.ledger().timestamp(),
            country_claim,
            age_upper_bound,
        };

        let pass_key = (Symbol::new(&env, PASS_PREFIX), next_id);
        env.storage().persistent().set(&pass_key, &metadata);
        env.storage().persistent().set(&owner_key, &next_id);

        log!(&env, "StellarPass minted: pass_id={}", next_id);

        Ok(next_id)
    }

    // ── Queries ───────────────────────────────────────────────────────────────

    pub fn has_pass(env: Env, owner: Address) -> bool {
        let k = (Symbol::new(&env, OWNER_PREFIX), owner);
        env.storage().persistent().has(&k)
    }

    pub fn get_pass(env: Env, pass_id: u64) -> Result<PassMetadata, PassError> {
        let k = (Symbol::new(&env, PASS_PREFIX), pass_id);
        env.storage().persistent().get(&k).ok_or(PassError::PassNotFound)
    }

    pub fn get_pass_id_for(env: Env, owner: Address) -> u64 {
        let k = (Symbol::new(&env, OWNER_PREFIX), owner);
        env.storage().persistent().get(&k).unwrap_or(0u64)
    }

    pub fn is_nullifier_spent(env: Env, nullifier_hash: BytesN<32>) -> bool {
        let k = (Symbol::new(&env, SPENT_PREFIX), nullifier_hash);
        env.storage().persistent().has(&k)
    }

    pub fn total_passes(env: Env) -> u64 {
        let k = Symbol::new(&env, KEY_NEXT_ID);
        env.storage().instance().get(&k).unwrap_or(0u64)
    }

    pub fn get_vk(env: Env) -> Option<VerificationKey> {
        env.storage().instance().get(&Symbol::new(&env, KEY_VK))
    }

    // ── Admin ─────────────────────────────────────────────────────────────────

    pub fn revoke_pass(env: Env, pass_id: u64) -> Result<(), PassError> {
        let admin: Address = env.storage()
            .instance()
            .get(&Symbol::new(&env, KEY_ADMIN))
            .ok_or(PassError::Unauthorized)?;
        admin.require_auth();

        let pass_key: (Symbol, u64) = (Symbol::new(&env, PASS_PREFIX), pass_id);
        let meta: PassMetadata = env.storage()
            .persistent()
            .get(&pass_key)
            .ok_or(PassError::PassNotFound)?;

        env.storage().persistent().remove(&(Symbol::new(&env, OWNER_PREFIX), meta.owner));
        env.storage().persistent().remove(&pass_key);
        Ok(())
    }
}

// ─── Groth16 verification helpers ────────────────────────────────────────────

/// Verify a Groth16 proof using BN254 pairing host functions.
///
/// Implements: e(-A, B) * e(alpha, beta) * e(vk_x, gamma) * e(C, delta) = 1
///
/// Reference: Protocol 25 BN254 host functions (CAP-0074)
///   env.crypto().bn254().g1_add, .g1_mul, .pairing_check
fn verify_groth16(
    env:           &Env,
    vk:            &VerificationKey,
    proof_a:       BytesN<64>,
    proof_b:       BytesN<128>,
    proof_c:       BytesN<64>,
    public_inputs: &Vec<U256>,
) -> Result<bool, PassError> {
    #[cfg(feature = "bn254")]
    {
        let bn254 = env.crypto().bn254();

    // ── Deserialise proof points ────────────────────────────────────────────
    let a = Bn254G1Affine::from_array(env, &proof_a.to_array());
    let b = Bn254G2Affine::from_array(env, &proof_b.to_array());
    let c = Bn254G1Affine::from_array(env, &proof_c.to_array());

    // ── Compute vk_x ────────────────────────────────────────────────────────
    // vk_x = gamma_abc[0] + Σ_{i=0}^{n_pub-1}  public_inputs[i] * gamma_abc[i+1]
    let mut vk_x = Bn254G1Affine::from_array(
        env,
        &vk.gamma_abc.get(0).unwrap().to_array(),
    );
    for i in 0..public_inputs.len() {
        let ic_i = Bn254G1Affine::from_array(
            env,
            &vk.gamma_abc.get(i + 1).unwrap().to_array(),
        );
        let scalar: Bn254Fr = public_inputs.get(i).unwrap().into();
        let term = bn254.g1_mul(&ic_i, &scalar);
        vk_x = bn254.g1_add(&vk_x, &term);
    }

    // ── Deserialise VK points ────────────────────────────────────────────────
    let alpha = Bn254G1Affine::from_array(env, &vk.alpha_g1.to_array());
    let beta  = Bn254G2Affine::from_array(env, &vk.beta_g2.to_array());
    let gamma = Bn254G2Affine::from_array(env, &vk.gamma_g2.to_array());
    let delta = Bn254G2Affine::from_array(env, &vk.delta_g2.to_array());

        // ── Negate A using the Neg trait (Protocol 25 BN254 SDK feature) ─────────
        let neg_a = -a;

        // ── Multi-pairing check ──────────────────────────────────────────────────
        // Returns true iff product of pairings == 1 in GT:
        //   e(-A, B) * e(alpha, beta) * e(vk_x, gamma) * e(C, delta) = 1
        let g1s = soroban_sdk::vec![env, neg_a, alpha, vk_x, c];
        let g2s = soroban_sdk::vec![env, b, beta, gamma, delta];

        Ok(bn254.pairing_check(g1s, g2s))
    }

    #[cfg(not(feature = "bn254"))]
    {
        Err(PassError::ProofSystemUnavailable)
    }
}

// ─── Utility helpers ──────────────────────────────────────────────────────────

/// Truncate a U256 to its low 32 bytes as BytesN<32>.
fn u256_to_bytes32(env: &Env, value: U256) -> BytesN<32> {
    let be = value.to_be_bytes();
    let len = be.len();
    let start = len.saturating_sub(32);
    let bytes: [u8; 32] = be.slice(start..len).try_into().unwrap_or([0u8; 32]);
    BytesN::from_array(env, &bytes)
}

/// Read the low 64 bits of a U256 as u64.
fn u256_to_u64(value: U256) -> u64 {
    value.to_u128().unwrap_or(0) as u64
}
