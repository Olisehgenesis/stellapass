import { generateKYCProof, countryToClaimInt } from './lib/zkProof';
import { KYCMerkleTree, generateSecret } from './lib/merkleTree';
import { hashStellarAddress } from './lib/stellar';
import { SorobanRpc, Contract, TransactionBuilder, BASE_FEE, xdr, Address, nativeToScVal } from '@stellar/stellar-sdk';

const network = process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? 'testnet';
const contractId = process.env.NEXT_PUBLIC_CONTRACT_ID ?? 'CD4V3GIYSJ3DELP2GDTRVT7DIHUGPSA5DFZETHYF3WDYD3TQGEXDKUCX';
const rpcUrl = network === 'mainnet' ? 'https://mainnet.stellar.validationcloud.io/v1/soroban/rpc' : 'https://soroban-testnet.stellar.org';
const passphrase = network === 'mainnet' ? 'Public Global Stellar Network ; September 2015' : 'Test SDF Network ; September 2015';

(async () => {
  const server = new SorobanRpc.Server(rpcUrl, { allowHttp: network !== 'mainnet' });
  const tree = new KYCMerkleTree();
  await tree.init();
  const secret = generateSecret();
  const idData = {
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
  const stellarAddress = 'GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX';
  const leaf = tree.addUser(userId, idData.country, idData.dob, stellarAddress, secret);
  const merkleProof = tree.getMerkleProof(leaf.index);
  const stellarAddrHash = await hashStellarAddress(stellarAddress);
  const proof = await generateKYCProof(leaf, merkleProof, idData, stellarAddress, stellarAddrHash, countryToClaimInt(idData.country), 2003, 'http://127.0.0.1:3000');
  const account = await server.getAccount(stellarAddress);
  const contract = new Contract(contractId);
  const publicInputsXdr = proof.publicInputs.map((s) => nativeToScVal(BigInt(s), { type: 'u256' }));
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: passphrase })
    .addOperation(contract.call('mint_pass', xdr.ScVal.scvBytes(Buffer.from(proof.proofABytes)), xdr.ScVal.scvBytes(Buffer.from(proof.proofBBytes)), xdr.ScVal.scvBytes(Buffer.from(proof.proofCBytes)), xdr.ScVal.scvVec(publicInputsXdr), new Address(stellarAddress).toScVal()))
    .setTimeout(30)
    .build();
  const simResult = await server.simulateTransaction(tx);
  console.log('hasError', Boolean((simResult as any).error));
  console.log('error', JSON.stringify((simResult as any).error, null, 2));
  console.log('resultType', typeof (simResult as any).result, (simResult as any).result && Object.keys((simResult as any).result));
  console.log('retval', (simResult as any).result?.retval);
  console.log('raw', JSON.stringify(simResult).slice(0, 3000));
})();
