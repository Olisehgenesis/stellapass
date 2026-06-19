export type PoseidonHashFn = {
  (inputs: bigint[]): Uint8Array;
  F: { toObject(h: Uint8Array): bigint };
};

let poseidonPromise: Promise<PoseidonHashFn> | null = null;

export async function loadPoseidon(): Promise<PoseidonHashFn> {
  if (poseidonPromise) return poseidonPromise;

  poseidonPromise = (async () => {
    const circomlibjs = await import('circomlibjs');
    const buildPoseidon = (circomlibjs as Partial<{
      buildPoseidon: () => Promise<PoseidonHashFn>;
    }>).buildPoseidon;

    if (typeof buildPoseidon !== 'function') {
      throw new Error(
        'circomlibjs Poseidon could not be loaded in the browser. ' +
        'The client bundle is likely excluding the ZK dependency.',
      );
    }

    return buildPoseidon();
  })().catch((err) => {
    poseidonPromise = null;
    throw err;
  });

  return poseidonPromise;
}
