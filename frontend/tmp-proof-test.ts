import { generateKYCProof, countryToClaimInt, verifyKYCProof } from './lib/zkProof';
import { KYCMerkleTree, generateSecret } from './lib/merkleTree';
import { hashStellarAddress } from './lib/stellar';
import type { ExtractedIDData } from './types/kyc';

(async () => {
  console.log('starting proof test');
  const tree = new KYCMerkleTree();
  await tree.init();
  console.log('tree initialized');

  const secret = generateSecret();
  const idData: ExtractedIDData = {
    firstName: 'Test',
    lastName: 'User',
    idNumber: 'TEST12345',
    country: 'UGA',
    dob: '2003-01-16',
    documentType: 'national_id' as const,
    nationality: 'UGA',
    placeOfBirth: 'Kampala',
    address: 'Test Address 123',
  };

  const userId = 'test-user-001';
  const stellarAddress = 'GCEW4PUCV7TAQ6O6T7F7CCYFH2K2X5T5K4K6NLSW6YIY3ZQG6V6JXQ4';
  const leaf = tree.addUser(userId, idData.country, idData.dob, stellarAddress, secret);
  const merkleProof = tree.getMerkleProof(leaf.index);
  const stellarAddrHash = await hashStellarAddress(stellarAddress);
  console.log('calling generateKYCProof');
  const proof = await generateKYCProof(
    leaf,
    merkleProof,
    idData,
    stellarAddress,
    stellarAddrHash,
    countryToClaimInt(idData.country),
    2003,
    'http://127.0.0.1:3000',
  );
  console.log('proof generated', proof.publicInputs.slice(0, 5));
  console.log('verifying proof');
  const valid = await verifyKYCProof(proof.proof, proof.publicInputs, 'http://127.0.0.1:3000');
  console.log('verification complete', valid);
})();
