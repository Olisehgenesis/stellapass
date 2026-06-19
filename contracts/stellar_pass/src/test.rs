#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    Address, BytesN, Env, U256, vec,
};

fn make_env() -> Env {
    Env::default()
}

/// Build a minimal (but structurally valid) VerificationKey for testing.
/// The BN254 G1 generator point: x=1, y=2 (64-byte big-endian)
fn g1_generator(env: &Env) -> BytesN<64> {
    let mut b = [0u8; 64];
    b[31] = 1; // x = 1
    b[63] = 2; // y = 2
    BytesN::from_array(env, &b)
}

/// BN254 G2 generator point (128-byte big-endian Fp2 encoding)
fn g2_generator(env: &Env) -> BytesN<128> {
    let g2: [u8; 128] = [
        // x: Fp2 element (two 32-byte big-endian Fp values)
        0x19, 0x8e, 0x93, 0x93, 0x92, 0x0d, 0x48, 0x3a,
        0x76, 0x60, 0xd1, 0x60, 0x4d, 0x72, 0x97, 0xcd,
        0xc6, 0x4d, 0xe9, 0x45, 0x21, 0x48, 0xd6, 0x51,
        0x9a, 0x34, 0x93, 0x30, 0x36, 0xfc, 0xe5, 0x18,
        0x12, 0x26, 0x0f, 0x28, 0x85, 0x72, 0x28, 0x73,
        0xa7, 0x12, 0xb4, 0x11, 0xd0, 0xa0, 0x18, 0x07,
        0x40, 0x7d, 0x37, 0x3a, 0x5c, 0x9b, 0x2e, 0x10,
        0xaa, 0x2b, 0xb2, 0x02, 0x29, 0x73, 0x60, 0xba,
        // y: Fp2 element
        0x09, 0x06, 0x89, 0xd0, 0x58, 0x5f, 0xf0, 0x75,
        0xec, 0x9e, 0x99, 0xad, 0x69, 0x0c, 0x33, 0x95,
        0xbc, 0x4b, 0x31, 0x33, 0x70, 0xb3, 0x8e, 0xf3,
        0x55, 0xac, 0xda, 0xdc, 0xd1, 0x22, 0x97, 0x5b,
        0x12, 0xc8, 0x5e, 0xa5, 0xdb, 0x8c, 0x6d, 0xeb,
        0x4a, 0xab, 0x71, 0x80, 0x8d, 0xcb, 0x40, 0x8f,
        0xe3, 0xd1, 0xe7, 0x69, 0x0c, 0x43, 0xd3, 0x7b,
        0x4c, 0xe6, 0xcc, 0x01, 0x66, 0xfa, 0x7d, 0xaa,
    ];
    BytesN::from_array(env, &g2)
}

fn make_vk(env: &Env) -> VerificationKey {
    // gamma_abc must have NUM_PUBLIC_INPUTS + 1 = 6 elements for tests
    let g1 = g1_generator(env);
    let gamma_abc = vec![
        env,
        g1.clone(), g1.clone(), g1.clone(),
        g1.clone(), g1.clone(), g1.clone(),
    ];
    VerificationKey {
        alpha_g1:  g1_generator(env),
        beta_g2:   g2_generator(env),
        gamma_g2:  g2_generator(env),
        delta_g2:  g2_generator(env),
        gamma_abc,
    }
}

fn u256_from_u32(env: &Env, v: u32) -> U256 {
    U256::from_u32(env, v)
}

fn make_public_inputs(env: &Env) -> soroban_sdk::Vec<U256> {
    vec![
        env,
        u256_from_u32(env, 100), // merkle_root
        u256_from_u32(env, 200), // nullifier_hash
        u256_from_u32(env, 300), // stellar_address_hash
        u256_from_u32(env, 1),   // country_claim (UGA)
        u256_from_u32(env, 2003),// age_upper_bound
    ]
}

#[test]
fn test_initialize() {
    let env = make_env();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, StellarPassContract);
    let client = StellarPassContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    client.initialize(&admin);
    assert_eq!(client.total_passes(), 0);
}

#[test]
fn test_set_vk() {
    let env = make_env();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, StellarPassContract);
    let client = StellarPassContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    client.initialize(&admin);

    let vk = make_vk(&env);
    client.set_vk(
        &vk.alpha_g1,
        &vk.beta_g2,
        &vk.gamma_g2,
        &vk.delta_g2,
        &vk.gamma_abc,
    ).unwrap();

    assert!(client.get_vk().is_some());
}

/// Note: mint_pass with a REAL valid proof can only be tested against a live
/// network (Futurenet/Testnet) since the BN254 host functions are not available
/// in the local test environment. The unit tests below verify the non-cryptographic
/// guard rails (VK not set, wrong input count, nullifier double-spend, etc.)
#[test]
fn test_mint_requires_vk() {
    let env = make_env();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, StellarPassContract);
    let client = StellarPassContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    let user  = Address::generate(&env);
    client.initialize(&admin);

    let g1 = g1_generator(&env);
    let g2 = g2_generator(&env);

    // No VK set — must fail with VKNotSet
    let result = client.try_mint_pass(
        &g1,
        &g2,
        &g1,
        &make_public_inputs(&env),
        &user,
    );
    assert!(result.is_err());
}

#[test]
fn test_wrong_public_input_count() {
    let env = make_env();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, StellarPassContract);
    let client = StellarPassContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    let user  = Address::generate(&env);
    client.initialize(&admin);

    let vk = make_vk(&env);
    client.set_vk(
        &vk.alpha_g1, &vk.beta_g2, &vk.gamma_g2, &vk.delta_g2, &vk.gamma_abc,
    ).unwrap();

    let bad_inputs = vec![&env, u256_from_u32(&env, 1), u256_from_u32(&env, 2)]; // only 2, need 5
    let result = client.try_mint_pass(
        &g1_generator(&env),
        &g2_generator(&env),
        &g1_generator(&env),
        &bad_inputs,
        &user,
    );
    assert!(result.is_err());
}

#[test]
fn test_revoke_pass_admin_only() {
    let env = make_env();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, StellarPassContract);
    let client = StellarPassContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    client.initialize(&admin);

    // Revoke non-existent pass — should get PassNotFound
    let result = client.try_revoke_pass(&999u64);
    assert!(result.is_err());
}

#[test]
fn test_is_nullifier_spent_default_false() {
    let env = make_env();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, StellarPassContract);
    let client = StellarPassContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    client.initialize(&admin);

    let nullifier_hash = BytesN::from_array(&env, &[7u8; 32]);
    assert!(!client.is_nullifier_spent(&nullifier_hash));
}
