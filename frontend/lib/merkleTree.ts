// ─────────────────────────────────────────────────────────────────────────────
// Client-side Merkle tree using Poseidon hash (via circomlibjs)
// PRIVACY NOTE: This tree is built and stored in browser memory ONLY.
//               It is NEVER serialised or sent to any server.
// ─────────────────────────────────────────────────────────────────────────────

import { loadPoseidon, type PoseidonHashFn } from './poseidon';

const TREE_LEVELS = 20;
const ZERO = 0n;

export interface KYCLeaf {
  userId:        string;
  country:       string;
  dob:           string;
  stellarAddress: string;
  secret:        bigint;
  nullifier:     bigint;
  nullifierHash: bigint;
  leaf:          bigint;
  index:         number;
}

export interface MerkleProof {
  pathElements: bigint[];
  pathIndices:  number[];
  root:         bigint;
}

// ─── KYCMerkleTree ────────────────────────────────────────────────────────────

export class KYCMerkleTree {
  private poseidon: PoseidonHashFn | null = null;
  private leaves: bigint[] = [];

  async init(): Promise<void> {
    if (this.poseidon) return;
    this.poseidon = await loadPoseidon();
  }

  // ── Internal helpers ────────────────────────────────────────────────────────

  private h(inputs: bigint[]): bigint {
    if (!this.poseidon) throw new Error('Call init() first');
    return this.poseidon.F.toObject(this.poseidon(inputs));
  }

  /** Encode a short UTF-8 string as a field element (≤ 31 bytes). */
  private strToField(s: string): bigint {
    const bytes = new TextEncoder().encode(s.slice(0, 31));
    return [...bytes].reduce((acc, b) => acc * 256n + BigInt(b), 0n);
  }

  private dobToFields(dob: string): [bigint, bigint, bigint] {
    const [y, mo, d] = dob.split('-').map((n) => BigInt(parseInt(n, 10)));
    return [y, mo, d];
  }

  // ── Public API ───────────────────────────────────────────────────────────────

  /**
   * Add a user to the tree.
   * Returns the leaf data including nullifier and index — all stays in browser.
   */
  addUser(
    userId:         string,
    country:        string,
    dob:            string,
    stellarAddress: string,
    secret:         bigint,
  ): KYCLeaf {
    const uid  = this.strToField(userId);
    const cty  = this.strToField(country);
    const [yr, mo, dy] = this.dobToFields(dob);
    const adr  = this.strToField(stellarAddress);

    // nullifier = H(userId, secret)  — private; used for double-spend prevention
    const nullifier     = this.h([uid, secret]);
    // nullifierHash = H(nullifier)  — public; goes on-chain
    const nullifierHash = this.h([nullifier]);

    // leaf = H(userId, country, dobYear, dobMonth, dobDay, stellarAddress, secret)
    const leaf = this.h([uid, cty, yr, mo, dy, adr, secret]);

    const index = this.leaves.length;
    this.leaves.push(leaf);

    return { userId, country, dob, stellarAddress, secret, nullifier, nullifierHash, leaf, index };
  }

  /** Generate Merkle inclusion proof for the leaf at `index`. */
  getMerkleProof(index: number): MerkleProof {
    const size    = Math.pow(2, TREE_LEVELS);
    let level     = [...this.leaves];
    while (level.length < size) level.push(ZERO);

    const pathElements: bigint[] = [];
    const pathIndices:  number[] = [];
    let cur = index;

    for (let lvl = 0; lvl < TREE_LEVELS; lvl++) {
      const isRight   = cur % 2 === 1;
      const sibling   = isRight ? cur - 1 : cur + 1;
      pathElements.push(level[sibling] ?? ZERO);
      pathIndices.push(isRight ? 1 : 0);

      const next: bigint[] = [];
      for (let i = 0; i < level.length; i += 2) {
        next.push(this.h([level[i] ?? ZERO, level[i + 1] ?? ZERO]));
      }
      level = next;
      cur   = Math.floor(cur / 2);
    }

    return { pathElements, pathIndices, root: level[0] ?? ZERO };
  }

  getRoot(): bigint {
    if (this.leaves.length === 0) return ZERO;
    return this.getMerkleProof(0).root;
  }

  get size() { return this.leaves.length; }
}

// ─── Standalone helpers ───────────────────────────────────────────────────────

/** Generate a cryptographically random 31-byte field element. */
export function generateSecret(): bigint {
  const bytes = new Uint8Array(31);
  crypto.getRandomValues(bytes);
  return [...bytes].reduce((acc, b) => acc * 256n + BigInt(b), 0n);
}

export const bigintToHex = (n: bigint) => '0x' + n.toString(16).padStart(64, '0');
export const hexToBigint = (h: string) => BigInt(h.startsWith('0x') ? h : '0x' + h);
