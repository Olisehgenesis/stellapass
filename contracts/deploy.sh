#!/usr/bin/env bash
# Deploy StellarPass contract to Stellar Testnet
# Requires: Rust wasm32v1-none target, Soroban CLI >= 21, Node.js
#
# Protocol 25/26: uses wasm32v1-none build target for BN254 host function support
set -euo pipefail

WASM_PATH="./target/wasm32v1-none/release/stellar_pass.wasm"
NETWORK="${STELLAR_NETWORK:-testnet}"
IDENTITY="${STELLAR_IDENTITY:-default}"
VK_JSON="${VK_JSON:-../frontend/public/circuits/verification_key.json}"

echo "Building contract (wasm32v1-none — Protocol 25/26)…"
# Install target if missing
rustup target add wasm32v1-none 2>/dev/null || true
cargo build --release --target wasm32v1-none --features bn254

echo "Optimising WASM…"
stellar contract optimize --wasm "$WASM_PATH"

echo "Deploying to ${NETWORK}…"
CONTRACT_ID=$(stellar contract deploy \
  --wasm "${WASM_PATH/.wasm/.optimized.wasm}" \
  --source "$IDENTITY" \
  --network "$NETWORK")

echo "Contract ID: ${CONTRACT_ID}"
echo "NEXT_PUBLIC_CONTRACT_ID=${CONTRACT_ID}" >> ../frontend/.env.local

echo "Initialising contract…"
ADMIN=$(stellar keys address "$IDENTITY")
stellar contract invoke \
  --id     "$CONTRACT_ID" \
  --source "$IDENTITY" \
  --network "$NETWORK" \
  -- initialize \
  --admin "$ADMIN"

echo "Setting Groth16 verification key…"
if [[ ! -f "$VK_JSON" ]]; then
  echo "ERROR: verification_key.json not found at $VK_JSON"
  echo "  Run 'cd ../circuits && bash setup.sh' first, then re-run deploy.sh"
  exit 1
fi

# Export VK to CLI hex arguments using the Node.js helper
VK_ARGS=$(node ../frontend/scripts/export-vk.js "$VK_JSON")
# shellcheck disable=SC2086
eval "stellar contract invoke \\
  --id '$CONTRACT_ID' \\
  --source '$IDENTITY' \\
  --network '$NETWORK' \\
  -- set_vk \\
  $VK_ARGS"

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "  StellarPass deployed, initialised, and VK uploaded."
echo "  Contract: ${CONTRACT_ID}"
echo "  Network:  ${NETWORK}"
echo ""
echo "  Update frontend/.env.local:"
echo "    NEXT_PUBLIC_CONTRACT_ID=${CONTRACT_ID}"
echo "    NEXT_PUBLIC_STELLAR_NETWORK=${NETWORK}"
echo "═══════════════════════════════════════════════════════════════"
