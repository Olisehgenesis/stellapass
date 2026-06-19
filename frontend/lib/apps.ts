import { computeAge } from '@/lib/parsers';

export interface AppRule {
  id: string;
  name: string;
  description: string;
  country?: string[];
  minAge?: number;
  maxAge?: number;
  requiredDocs?: string[];
}

export interface IdentityBundle {
  firstName: string;
  lastName: string;
  country: string;
  dob: string;
  documentType: 'passport' | 'driver_license' | 'national_id';
  idNumber: string;
  nationality?: string;
  expiryDate?: string;
  issueDate?: string;
  address?: string;
  placeOfBirth?: string;
  signature?: string;
  encryptedPayload?: string;
}

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
}

export const APP_RULES: AppRule[] = [
  {
    id: 'airdrips',
    name: 'Airdrips',
    description: 'Claim eligible airdrops for verified adults in supported regions.',
    country: ['USA'],
    minAge: 18,
    requiredDocs: ['passport', 'driver_license', 'national_id'],
  },
];

export function evaluateAppEligibility(identity: Partial<IdentityBundle>, rule: AppRule): EligibilityResult {
  const reasons: string[] = [];
  const age = identity.dob ? computeAge(identity.dob) : null;

  if (identity.country && rule.country?.includes(identity.country)) {
    reasons.push('Country matches');
  } else if (rule.country) {
    return { eligible: false, reasons: ['Country does not match'] };
  }

  if (typeof age === 'number' && typeof rule.minAge === 'number' && age >= rule.minAge) {
    reasons.push('Age requirement satisfied');
  } else if (typeof rule.minAge === 'number') {
    return { eligible: false, reasons: ['Age requirement not satisfied'] };
  }

  return {
    eligible: reasons.length > 0,
    reasons,
  };
}

export function createIdentityBundle(payload: Partial<IdentityBundle>): IdentityBundle {
  return {
    firstName: payload.firstName ?? 'Unknown',
    lastName: payload.lastName ?? 'User',
    country: payload.country ?? 'USA',
    dob: payload.dob ?? '1970-01-01',
    documentType: payload.documentType ?? 'national_id',
    idNumber: payload.idNumber ?? '000000',
    nationality: payload.nationality,
    expiryDate: payload.expiryDate,
    issueDate: payload.issueDate,
    address: payload.address,
    placeOfBirth: payload.placeOfBirth,
    signature: payload.signature,
    encryptedPayload: payload.encryptedPayload,
  };
}

export function encodeIdentityBundle(bundle: IdentityBundle): string {
  return Buffer.from(JSON.stringify(bundle)).toString('base64');
}
