// ─────────────────────────────────────────────────────────────────────────────
// KYC Type Definitions — Browser-Only
// PRIVACY NOTE: All ExtractedIDData instances exist ONLY in browser memory.
//               They are NEVER serialised to a server or persisted to disk.
// ─────────────────────────────────────────────────────────────────────────────

export interface ExtractedIDData {
  firstName:    string;
  lastName:     string;
  idNumber:     string;
  /** ISO 3166-1 alpha-3 country code (e.g. "UGA", "USA", "GBR") */
  country:      string;
  /** ISO 8601 date string (e.g. "2003-03-12") */
  dob:          string;
  documentType: 'passport' | 'driver_license' | 'national_id';
  expiryDate?:  string;
  issueDate?:   string;
  nationality?: string;
  placeOfBirth?: string;
  address?:     string;
}

export interface FaceMatchResult {
  /** Euclidean distance (lower = more similar). face-api.js typical threshold ≈ 0.5 */
  distance:           number;
  /** Normalised 0–1 score (higher = better match) */
  score:              number;
  passed:             boolean;
  idFaceDetected:     boolean;
  selfieFaceDetected: boolean;
}

export interface LivenessResult {
  blinkCount:    number;  // Number of blinks detected
  headTurnLeft:  boolean;
  headTurnRight: boolean;
  overallScore:  number;  // 0.0 – 1.0
  passed:        boolean;
}

export interface KYCDecision {
  approved:      boolean;
  faceScore:     number;
  livenessScore: number;
  reason?:       string;
}

export interface MerkleLeafData {
  userId:         string;   // Random UUID (browser-generated, never sent to server)
  leafIndex:      number;
  leafValue:      bigint;
  merkleRoot:     bigint;
  nullifier:      bigint;
  nullifierHash:  bigint;
  pathElements:   bigint[];
  pathIndices:    number[];
  secret:         bigint;
}

export interface Groth16Proof {
  pi_a:     string[];
  pi_b:     string[][];
  pi_c:     string[];
  protocol: string;
  curve:    string;
}

export interface ZKProofResult {
  /** snarkjs raw proof (for local browser verification) */
  proof:          Groth16Proof;
  /** BN254-encoded proof points for Soroban contract (Protocol 25/26) */
  proofABytes:    Uint8Array;   // G1 point A — 64 bytes, big-endian
  proofBBytes:    Uint8Array;   // G2 point B — 128 bytes, big-endian
  proofCBytes:    Uint8Array;   // G1 point C — 64 bytes, big-endian
  /** Public inputs as decimal strings (circuit declaration order):
   *  [0] merkle_root, [1] nullifier_hash, [2] stellar_address_hash,
   *  [3] country_claim, [4] age_upper_bound
   */
  publicInputs:   string[];
  merkleRoot:     string;
  nullifierHash:  string;
}

export interface NFTPassMetadata {
  passId:          string;
  owner:           string;   // Stellar G... address
  mintedAt:        number;   // Unix ms
  merkleRoot:      string;
  countryClaim:    number;
  ageUpperBound:   number;
  txHash?:         string;
}

export type KYCStep =
  | 'id-upload'
  | 'selfie'
  | 'liveness'
  | 'decision'
  | 'zk-proof'
  | 'minting'
  | 'complete';

export interface KYCState {
  step:            KYCStep;
  // PRIVATE — browser memory only
  extractedData:   ExtractedIDData | null;
  idPhotoDataUrl:  string | null;
  selfieDataUrl:   string | null;
  faceMatch:       FaceMatchResult | null;
  liveness:        LivenessResult  | null;
  decision:        KYCDecision     | null;
  merkleData:      MerkleLeafData  | null;
  // PUBLIC — goes on-chain
  zkProof:         ZKProofResult   | null;
  nftPass:         NFTPassMetadata | null;
  stellarAddress:  string | null;
  error:           string | null;
}

// Verification thresholds
export const FACE_SCORE_THRESHOLD      = 0.85;
export const FACE_DISTANCE_THRESHOLD   = 0.50; // face-api.js euclidean
export const LIVENESS_THRESHOLD        = 0.80;
export const REQUIRED_BLINKS           = 2;

// ZK claim encoding
export const COUNTRY_TO_INT: Record<string, number> = {
  UGA: 1, USA: 2, GBR: 3, NGA: 4, KEN: 5,
  ZAF: 6, GHA: 7, TZA: 8, RWA: 9, ETH: 10,
  IND: 11, CHN: 12, DEU: 13, FRA: 14, ITA: 15,
};
