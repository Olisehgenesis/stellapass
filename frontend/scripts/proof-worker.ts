import { generateKYCProof, verifyKYCProof, countryToClaimInt } from '../lib/zkProof';
import { KYCMerkleTree, generateSecret } from '../lib/merkleTree';
import { hashStellarAddress } from '../lib/stellar';

async function main() {
  const baseUrl = process.env.PROOF_BASE_URL ?? 'http://127.0.0.1:3000';
  const userId = process.env.PROOF_USER_ID ?? 'test-user-001';
  const stellarAddress = process.env.PROOF_STELLAR_ADDRESS ?? 'GCEW4PUCV7TAQ6O6T7F7CCYFH2K2X5T5K4K6NLSW6YIY3ZQG6V6JXQ4';
  const country = process.env.PROOF_COUNTRY ?? 'UGA';
  const dob = process.env.PROOF_DOB ?? '2003-01-16';
  const secretInput = process.env.PROOF_SECRET;
  const ageUpperBound = Number(process.env.PROOF_AGE_UPPER_BOUND ?? '2003');

  const tree = new KYCMerkleTree();
  await tree.init();

  const secret = secretInput ? BigInt(secretInput) : generateSecret();
  const leaf = tree.addUser(userId, country, dob, stellarAddress, secret);
  const merkleProof = tree.getMerkleProof(leaf.index);
  const stellarAddrHash = await hashStellarAddress(stellarAddress);

  const proof = await generateKYCProof(
    leaf,
    merkleProof,
    {
      firstName: 'Test',
      lastName: 'User',
      idNumber: 'TEST12345',
      country,
      dob,
      documentType: 'national_id',
      nationality: country,
      placeOfBirth: 'Kampala',
      address: 'Test Address 123',
    },
    stellarAddress,
    stellarAddrHash,
    countryToClaimInt(country),
    ageUpperBound,
    baseUrl,
  );

  const localValid = await verifyKYCProof(proof.proof, proof.publicInputs, baseUrl).catch((err: unknown) => ({
    ok: false,
    error: err instanceof Error ? err.message : String(err),
  }));

  process.stdout.write(JSON.stringify({
    ok: true,
    proofGenerated: true,
    localVerification: typeof localValid === 'boolean' ? { ok: localValid } : localValid,
    proofSummary: {
      merkleRoot: proof.merkleRoot,
      nullifierHash: proof.nullifierHash,
      publicInputs: proof.publicInputs,
    },
  }));
  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
