/**
 * POST /api/kyc/verify-attestations
 *
 * Called by ZKProofGenerator before generating the proof.
 * Validates all three step tokens (id-scan, face-match, liveness) are:
 *   - Signed by this server (not forged)
 *   - Not expired
 *   - All passing
 *
 * Body: { idToken: string; faceToken: string; livenessToken: string }
 * Response: { valid: boolean; claims: { country, dob, score, passed } }
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyAttestation }          from '@/lib/serverAttestation';
import { screenAgainstWatchlist }     from '@/lib/ofac';
import { buildIdentityFingerprint, createIdentityRegistry } from '@/lib/identity';

export const runtime = 'nodejs';

declare global {
  var __stellarPassIdentityRegistry: ReturnType<typeof createIdentityRegistry> | undefined;
}

const identityRegistry = globalThis.__stellarPassIdentityRegistry ??= createIdentityRegistry();

export async function POST(req: NextRequest) {
  try {
    const { idToken, faceToken, livenessToken } = await req.json() as {
      idToken: string;
      faceToken: string;
      livenessToken: string;
    };

    if (!idToken || !faceToken || !livenessToken) {
      return NextResponse.json({ valid: false, error: 'Missing tokens' }, { status: 400 });
    }

    // Verify all three — jwtVerify throws if expired or signature invalid
    const [idClaims, faceClaims, livenessClaims] = await Promise.all([
      verifyAttestation(idToken),
      verifyAttestation(faceToken),
      verifyAttestation(livenessToken),
    ]);

    // Check step labels (prevents token-swapping attacks)
    if (idClaims['step'] !== 'id-scan') {
      return NextResponse.json({ valid: false, error: 'Invalid id token' }, { status: 400 });
    }
    if (faceClaims['step'] !== 'face-match') {
      return NextResponse.json({ valid: false, error: 'Invalid face token' }, { status: 400 });
    }
    if (livenessClaims['step'] !== 'liveness') {
      return NextResponse.json({ valid: false, error: 'Invalid liveness token' }, { status: 400 });
    }

    // Check all steps passed
    const facePass     = faceClaims['passed']     === true;
    const livenessPass = livenessClaims['passed'] === true;
    const idValid      = idClaims['idValid']      === true;

    const watchlist = screenAgainstWatchlist({
      firstName: idClaims['firstName'] as string | undefined,
      lastName:  idClaims['lastName'] as string | undefined,
      dob:       idClaims['dob'] as string | undefined,
      country:   idClaims['country'] as string | undefined,
    });

    if (!facePass || !livenessPass || !idValid) {
      return NextResponse.json({
        valid: false,
        error: 'One or more verification steps did not pass',
        detail: { idValid, facePass, livenessPass },
      }, { status: 422 });
    }

    const fingerprint = buildIdentityFingerprint({
      firstName: idClaims['firstName'] as string | undefined,
      lastName:  idClaims['lastName'] as string | undefined,
      idNumber:  idClaims['idNumber'] as string | undefined,
      dob:       idClaims['dob'] as string | undefined,
      country:   idClaims['country'] as string | undefined,
      documentType: idClaims['documentType'] as string | undefined,
    });

    if (!identityRegistry.register(fingerprint)) {
      return NextResponse.json({
        valid: false,
        error: 'This verified identity has already been registered once',
        identityFingerprint: fingerprint,
      }, { status: 409 });
    }

    if (watchlist.status === 'flagged') {
      return NextResponse.json({
        valid: false,
        error: 'OFAC / sanctions screening flagged this applicant',
        watchlist,
      }, { status: 403 });
    }

    // Return the verified claims for use as ZK proof inputs
    return NextResponse.json({
      valid: true,
      watchlist,
      claims: {
        country:            idClaims['country']      as string,
        dob:                idClaims['dob']          as string,
        documentType:       idClaims['documentType'] as string,
        faceScore:          faceClaims['score']      as number,
        livenessScore:      livenessClaims['score']  as number,
        blinkCount:         livenessClaims['blinkCount'] as number,
        identityFingerprint: fingerprint,
      },
    });
  } catch (err) {
    console.error('[/api/kyc/verify-attestations]', err);
    // JWT errors (expired, invalid sig) show as 401
    const isJwtError = err instanceof Error && (
      err.message.includes('expired') ||
      err.message.includes('signature') ||
      err.message.includes('invalid')
    );
    return NextResponse.json(
      { valid: false, error: isJwtError ? 'Token expired or invalid — please restart KYC' : 'Verification failed' },
      { status: isJwtError ? 401 : 500 },
    );
  }
}
