import crypto from 'node:crypto';

export interface IdentityFingerprintInput {
  firstName?: string;
  lastName?: string;
  idNumber?: string;
  dob?: string;
  country?: string;
  documentType?: string;
}

function normalizeValue(value?: string) {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export function buildIdentityFingerprint(input: IdentityFingerprintInput): string {
  const firstName = normalizeValue(input.firstName);
  const lastName = normalizeValue(input.lastName);
  const idNumber = normalizeValue(input.idNumber);
  const dob = normalizeValue(input.dob);
  const country = normalizeValue(input.country);
  const documentType = normalizeValue(input.documentType);

  const source = [firstName, lastName, idNumber, dob, country, documentType].join('|');
  return crypto.createHash('sha256').update(source).digest('hex');
}

export function createIdentityRegistry() {
  const seen = new Set<string>();

  return {
    register(fingerprint: string) {
      if (!fingerprint || seen.has(fingerprint)) return false;
      seen.add(fingerprint);
      return true;
    },
    has(fingerprint: string) {
      return seen.has(fingerprint);
    },
    size() {
      return seen.size;
    },
  };
}
