#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
FRONTEND_DIR="$REPO_ROOT/frontend"
PUBLIC_DIR="$FRONTEND_DIR/public/circuits"

mkdir -p "$PUBLIC_DIR"

if ! command -v circom >/dev/null 2>&1; then
  echo "circom is not installed. Install it first: https://docs.circom.io/getting-started/installation/"
  exit 1
fi

if ! command -v snarkjs >/dev/null 2>&1; then
  echo "snarkjs is not installed. Install it first: npm install -g snarkjs"
  exit 1
fi

mkdir -p "$PUBLIC_DIR"

circom "$SCRIPT_DIR/kyc_verifier.circom" --r1cs --wasm --sym -o "$PUBLIC_DIR"

snarkjs powersoftau new bn128 14 "$PUBLIC_DIR/pot14_0000.ptau" -v
snarkjs powersoftau contribute "$PUBLIC_DIR/pot14_0000.ptau" "$PUBLIC_DIR/pot14_0001.ptau" --name="First contribution" -v -e="random"
snarkjs powersoftau prepare phase2 "$PUBLIC_DIR/pot14_0001.ptau" "$PUBLIC_DIR/pot14_final.ptau" -v
snarkjs groth16 setup "$PUBLIC_DIR/kyc_verifier.r1cs" "$PUBLIC_DIR/pot14_final.ptau" "$PUBLIC_DIR/kyc_verifier_0000.zkey"
snarkjs zkey contribute "$PUBLIC_DIR/kyc_verifier_0000.zkey" "$PUBLIC_DIR/kyc_verifier_final.zkey" --name="1st Contributor" -v -e="random"
snarkjs zkey export verificationkey "$PUBLIC_DIR/kyc_verifier_final.zkey" "$PUBLIC_DIR/verification_key.json"

mv "$PUBLIC_DIR/kyc_verifier_js/kyc_verifier.wasm" "$PUBLIC_DIR/kyc_verifier.wasm"
rm -rf "$PUBLIC_DIR/kyc_verifier_js"

echo "Circuit artifacts are ready in $PUBLIC_DIR"
