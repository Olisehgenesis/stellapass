import { spawn } from 'node:child_process';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type { ExtractedIDData } from '@/types/kyc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_ID_DATA: ExtractedIDData = {
  firstName: 'Test',
  lastName: 'User',
  idNumber: 'TEST12345',
  country: 'UGA',
  dob: '2003-01-16',
  documentType: 'national_id',
  nationality: 'UGA',
  placeOfBirth: 'Kampala',
  address: 'Test Address 123',
};

const DEFAULT_STELLAR_ADDRESS = 'GCEW4PUCV7TAQ6O6T7F7CCYFH2K2X5T5K4K6NLSW6YIY3ZQG6V6JXQ4';

export async function GET() {
  return NextResponse.json({
    message: 'Use POST to run the test proof flow.',
    sample: {
      idData: DEFAULT_ID_DATA,
      stellarAddress: DEFAULT_STELLAR_ADDRESS,
      userId: 'test-user-001',
      mint: false,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const idData: ExtractedIDData = {
      ...DEFAULT_ID_DATA,
      ...body?.idData,
    };
    const stellarAddress = String(body?.stellarAddress ?? DEFAULT_STELLAR_ADDRESS);
    const userId = String(body?.userId ?? 'test-user-001');
    const mint = Boolean(body?.mint);
    const dobYear = parseInt(idData.dob.split('-')[0], 10);
    const ageUpperBound = Number(body?.ageUpperBound ?? dobYear);

    const workerPath = path.join(process.cwd(), 'scripts', 'proof-worker.ts');
    const tsxCli = path.join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');

    const child = spawn(
      process.execPath,
      [tsxCli, workerPath],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          PROOF_BASE_URL: req.nextUrl.origin,
          PROOF_USER_ID: userId,
          PROOF_STELLAR_ADDRESS: stellarAddress,
          PROOF_COUNTRY: idData.country,
          PROOF_DOB: idData.dob,
          PROOF_SECRET: body?.secret ? String(body.secret) : '',
          PROOF_AGE_UPPER_BOUND: String(ageUpperBound),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`Proof worker timed out after 10 minutes. stderr: ${stderr}`));
      }, 10 * 60 * 1000);

      child.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });

      child.on('close', (code) => {
        clearTimeout(timeout);
        resolve({ code, stdout, stderr });
      });
    });

    if (result.code !== 0) {
      throw new Error(`Proof worker failed (${result.code}). stderr: ${result.stderr}`);
    }

    const payload = JSON.parse(result.stdout || '{}');
    return NextResponse.json({
      ok: true,
      message: 'Proof generation succeeded.',
      proofGenerated: true,
      mintRequested: mint,
      ...payload,
    });
  } catch (err) {
    console.error('[test-proof]', err);
    return NextResponse.json(
      {
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
