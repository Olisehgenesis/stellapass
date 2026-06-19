// ─────────────────────────────────────────────────────────────────────────────
// Client-side ID text parsers
// PRIVACY NOTE: All parsing runs in the browser. Data never leaves this module.
// ─────────────────────────────────────────────────────────────────────────────

import type { ExtractedIDData } from '@/types/kyc';

// Map of MRZ country abbreviations to ISO-3166 alpha-3
const MRZ_COUNTRY: Record<string, string> = {
  UGA: 'UGA', USA: 'USA', GBR: 'GBR', NGA: 'NGA', KEN: 'KEN',
  ZAF: 'ZAF', GHA: 'GHA', TZA: 'TZA', RWA: 'RWA', ETH: 'ETH',
  ENG: 'GBR', SCO: 'GBR', WAL: 'GBR', IND: 'IND', CHN: 'CHN',
  DEU: 'DEU', FRA: 'FRA', ITA: 'ITA', AUS: 'AUS', CAN: 'CAN',
};

// ─── MRZ (Passport TD3 – two 44-char lines) ──────────────────────────────────

export function parseMRZText(rawText: string): Partial<ExtractedIDData> | null {
  const lines = rawText
    .toUpperCase()
    .split('\n')
    .map((l) => l.replace(/\s/g, ''))
    .filter((l) => l.length >= 44);

  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i];
    const b = lines[i + 1];
    if ((a.startsWith('P<') || a.startsWith('PC')) && a.length === 44 && b.length === 44) {
      return parseMRZPassport(a, b);
    }
  }

  // TD1 – three 30-char lines
  for (let i = 0; i < lines.length - 2; i++) {
    if (lines[i].length === 30 && lines[i + 1].length === 30 && lines[i + 2].length === 30) {
      return parseMRZTD1(lines[i], lines[i + 1], lines[i + 2]);
    }
  }

  return null;
}

function parseMRZPassport(line1: string, line2: string): Partial<ExtractedIDData> {
  const countryRaw  = line1.slice(2, 5);
  const nameRaw     = line1.slice(5).replace(/<+$/, '');
  const [last, ...firstParts] = nameRaw.split('<<');
  const firstName   = firstParts.join(' ').replace(/</g, ' ').trim();
  const lastName    = last.replace(/</g, ' ').trim();

  const idNumber = line2.slice(0, 9).replace(/</g, '');
  const country  = MRZ_COUNTRY[countryRaw] ?? countryRaw;
  const dobRaw   = line2.slice(13, 19); // YYMMDD

  return {
    firstName:    capitalize(firstName),
    lastName:     capitalize(lastName),
    idNumber,
    country,
    dob:          mrzDateToISO(dobRaw),
    documentType: 'passport',
  };
}

function parseMRZTD1(l1: string, l2: string, l3: string): Partial<ExtractedIDData> {
  const idNumber = l1.slice(5, 14).replace(/</g, '');
  const dobRaw   = l2.slice(0, 6);
  const nameRaw  = l3.replace(/<+$/, '');
  const [last, ...firstParts] = nameRaw.split('<<');
  const firstName = firstParts.join(' ').replace(/</g, ' ').trim();

  return {
    firstName:    capitalize(firstName),
    lastName:     capitalize(last.replace(/</g, ' ').trim()),
    idNumber,
    dob:          mrzDateToISO(dobRaw),
    documentType: 'national_id',
  };
}

// ─── AAMVA PDF417 barcode (US/CA driver's licences) ──────────────────────────

export function parseAAMVABarcode(text: string): Partial<ExtractedIDData> | null {
  if (!text.includes('AAMVA') && !text.includes('DAQ')) return null;

  const fields: Record<string, string> = {};
  const re = /([A-Z]{3})([^\r\n]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    fields[m[1]] = m[2].trim();
  }

  const firstName = fields['DAC'] ?? fields['DCT'] ?? '';
  const lastName  = fields['DCS'] ?? fields['DAB'] ?? '';
  const idNumber  = fields['DAQ'] ?? '';
  const dobRaw    = fields['DBB'] ?? ''; // MMDDYYYY

  let dob = '';
  if (dobRaw.length === 8) {
    dob = `${dobRaw.slice(4)}-${dobRaw.slice(0, 2)}-${dobRaw.slice(2, 4)}`;
  }

  if (!firstName && !lastName) return null;

  return {
    firstName:    capitalize(firstName),
    lastName:     capitalize(lastName),
    idNumber,
    dob,
    country:      'USA',
    documentType: 'driver_license',
  };
}

// ─── Generic heuristic fallback ──────────────────────────────────────────────

export function parseGenericIDText(text: string): Partial<ExtractedIDData> {
  const result: Partial<ExtractedIDData> = {};
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    if (!result.dob) {
      const m = line.match(/\b(\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}[-/]\d{4})\b/);
      if (m) result.dob = normalizeDateString(m[1]);
    }

    if (!result.idNumber) {
      const m = line.match(/\b([A-Z]\d{7,9}|\d{8,12})\b/);
      if (m) result.idNumber = m[1];
    }

    if (!result.country) {
      const m = line.match(/\b(UGA|USA|GBR|NGA|KEN|ZAF|GHA|TZA|ETH|IND|CHN|DEU|FRA|ITA)\b/i);
      if (m) result.country = m[1].toUpperCase();
    }

    if (!result.firstName || !result.lastName) {
      const name = extractNameFromLine(line);
      if (name) {
        result.firstName = result.firstName ?? name.firstName;
        result.lastName = result.lastName ?? name.lastName;
      }
    }
  }

  return result;
}

function extractNameFromLine(line: string): { firstName: string; lastName: string } | null {
  const cleaned = line
    .replace(/^(name|full name|surname|given names?|first name|last name)\s*[:\-]\s*/i, '')
    .replace(/\b(passport|id|no|number|dob|date of birth|driver license|driver's license|license|card)\b.*$/i, '')
    .trim();

  if (!cleaned || /\d/.test(cleaned)) return null;

  const placeholderPattern = /^(image|img|---|___|name|full name|surname|given names?|first name|last name)$/i;
  if (placeholderPattern.test(cleaned)) return null;

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;

  const candidate = words.join(' ');
  if (!/^[A-Za-z'\-]+(?:\s+[A-Za-z'\-]+)+$/.test(candidate)) return null;

  const [firstName, ...rest] = words;
  if (firstName.length < 3 || rest.join(' ').length < 3) return null;
  if (['driver', 'license', 'card', 'passport', 'id', 'go', 'dl', 'no', 'name'].includes(firstName.toLowerCase())) return null;
  if (rest.some((word) => ['driver', 'license', 'card', 'passport', 'id', 'go', 'dl', 'no', 'name'].includes(word.toLowerCase()))) return null;
  if (words.some((word) => /^(image|img|---|___)$/i.test(word))) return null;

  return {
    firstName: capitalize(firstName),
    lastName: capitalize(rest.join(' ')),
  };
}

// ─── Validation & helpers ────────────────────────────────────────────────────

export function validateExtractedData(d: Partial<ExtractedIDData>): d is ExtractedIDData {
  return !!(d.firstName && d.lastName && d.idNumber && d.dob && d.documentType);
}

export function computeAge(dob: string): number {
  const birth = new Date(dob);
  const now   = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return age;
}

function mrzDateToISO(yymmdd: string): string {
  const yy = parseInt(yymmdd.slice(0, 2), 10);
  const mm = yymmdd.slice(2, 4);
  const dd = yymmdd.slice(4, 6);
  const year = yy > 30 ? 1900 + yy : 2000 + yy;
  return `${year}-${mm}-${dd}`;
}

function normalizeDateString(raw: string): string {
  const parts = raw.split(/[-/]/);
  if (parts[0].length === 4) return parts.join('-');
  if (parts[2].length === 4) {
    return `${parts[2]}-${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
  }
  return raw;
}

function capitalize(str: string): string {
  return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}
