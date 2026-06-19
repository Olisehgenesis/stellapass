import type { ExtractedIDData } from '@/types/kyc';

export async function parseOCRWithGroq(ocrText: string): Promise<Partial<ExtractedIDData> | null> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || !ocrText.trim()) return null;

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        temperature: 0,
        messages: [
          {
            role: 'system',
            content:
              'You extract structured identity-document fields from OCR text. Return JSON only. Use null for missing values and never include commentary.',
          },
          {
            role: 'user',
            content: `Extract these fields from the OCR text and return compact JSON only with these exact keys: firstName, lastName, idNumber, country, dob, documentType, expiryDate, issueDate, nationality, placeOfBirth, address.\nRules:\n- documentType must be one of passport, national_id, driver_license.\n- dob, expiryDate, and issueDate must be YYYY-MM-DD when present.\n- country should be a 3-letter ISO code when possible.\n- If a field is not found, use null.\nOCR text:\n${ocrText}`,
          },
        ],
      }),
    });

    if (!response.ok) return null;

    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const content = payload.choices?.[0]?.message?.content ?? '';
    return normalizeGroqExtraction(content);
  } catch {
    return null;
  }
}

export function mergeParsedIDData(
  ...sources: Array<Partial<ExtractedIDData> | null | undefined>
): Partial<ExtractedIDData> {
  const merged: Partial<ExtractedIDData> = {};

  for (const source of sources) {
    if (!source) continue;

    for (const [key, value] of Object.entries(source)) {
      const cleaned = sanitizeParsedValue(key, value);
      if (cleaned) {
        (merged as Record<string, string>)[key] = cleaned;
      }
    }
  }

  return merged;
}

function sanitizeParsedValue(key: string, value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;

  const trimmed = value.trim();
  if (!trimmed) return undefined;

  if (/^(image|img|---+|___+|name|full name|surname|given names?|first name|last name)$/i.test(trimmed)) {
    return undefined;
  }

  if (['firstName', 'lastName'].includes(key)) {
    if (!/^[A-Za-z][A-Za-z'\-]{1,}$/.test(trimmed)) return undefined;
    return trimmed;
  }

  if (key === 'documentType') {
    return trimmed;
  }

  if (key === 'country') {
    return trimmed.length === 3 ? trimmed.toUpperCase() : undefined;
  }

  if (key === 'dob' || key === 'expiryDate' || key === 'issueDate') {
    return trimmed;
  }

  if (key === 'idNumber') {
    return /^[A-Za-z0-9-]{2,}$/.test(trimmed) ? trimmed : undefined;
  }

  return trimmed;
}

function normalizeGroqExtraction(raw: string): Partial<ExtractedIDData> | null {
  const cleaned = stripCodeFences(raw).trim();
  if (!cleaned) return null;

  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;

    const firstName = typeof parsed.firstName === 'string' ? parsed.firstName.trim() : '';
    const lastName = typeof parsed.lastName === 'string' ? parsed.lastName.trim() : '';
    const idNumber = typeof parsed.idNumber === 'string' ? parsed.idNumber.trim() : '';
    const country = normalizeCountry(parsed.country);
    const dob = normalizeDob(parsed.dob);
    const documentType = normalizeDocumentType(parsed.documentType);
    const expiryDate = normalizeDob(parsed.expiryDate);
    const issueDate = normalizeDob(parsed.issueDate);
    const nationality = typeof parsed.nationality === 'string' ? parsed.nationality.trim() : '';
    const placeOfBirth = typeof parsed.placeOfBirth === 'string' ? parsed.placeOfBirth.trim() : '';
    const address = typeof parsed.address === 'string' ? parsed.address.trim() : '';

    const result: Partial<ExtractedIDData> = {};
    if (firstName && firstName.length >= 3) result.firstName = firstName;
    if (lastName && lastName.length >= 3) result.lastName = lastName;
    if (idNumber) result.idNumber = idNumber;
    if (country) result.country = country;
    if (dob) result.dob = dob;
    if (documentType) result.documentType = documentType;
    if (expiryDate) result.expiryDate = expiryDate;
    if (issueDate) result.issueDate = issueDate;
    if (nationality) result.nationality = nationality;
    if (placeOfBirth) result.placeOfBirth = placeOfBirth;
    if (address) result.address = address;

    return Object.keys(result).length ? result : null;
  } catch {
    return null;
  }
}

function stripCodeFences(raw: string): string {
  const match = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return match ? match[1] : raw;
}

function normalizeCountry(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toUpperCase();
  return normalized.length === 3 ? normalized : undefined;
}

function normalizeDob(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  const match = trimmed.match(/(\d{4})[-/](\d{2})[-/](\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : undefined;
}

function normalizeDocumentType(value: unknown): ExtractedIDData['documentType'] | undefined {
  if (typeof value !== 'string') return undefined;

  const lowered = value.toLowerCase().replace(/\s+/g, '_');
  switch (lowered) {
    case 'passport':
    case 'passport_card':
      return 'passport';
    case 'national_id':
    case 'nationalid':
    case 'id_card':
    case 'national-id':
      return 'national_id';
    case 'driver_license':
    case 'driverlicence':
    case 'driver_license_card':
    case 'drivers_license':
      return 'driver_license';
    default:
      return undefined;
  }
}
