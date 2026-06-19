'use client';
// ─────────────────────────────────────────────────────────────────────────────
// SelfieCapture – Server-verified face match
// Both ID photo and selfie are sent to /api/kyc/face-match.
// The server runs face-api.js (Node.js fork) and returns a signed JWT.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useRef, useCallback, useEffect } from 'react';
import { Camera, Check, X, RefreshCw, User, AlertCircle } from 'lucide-react';
import { Button }         from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge }          from '@/components/ui/Badge';
import type { FaceMatchResult } from '@/types/kyc';
import { FACE_SCORE_THRESHOLD } from '@/types/kyc';

const MODELS_PATH = '/models';

interface SelfieCaptureProps {
  idPhotoDataUrl: string;
  onComplete:     (result: FaceMatchResult, selfieDataUrl: string, attestationToken: string) => void;
}

type Phase = 'ready' | 'capturing' | 'analysing' | 'done' | 'error';

export function SelfieCapture({ idPhotoDataUrl, onComplete }: SelfieCaptureProps) {
  const [phase,      setPhase]      = useState<Phase>('ready');
  const [selfieUrl,  setSelfieUrl]  = useState<string | null>(null);
  const [result,     setResult]     = useState<FaceMatchResult | null>(null);
  const [error,      setError]      = useState<string | null>(null);

  const videoRef   = useRef<HTMLVideoElement>(null);
  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const streamRef  = useRef<MediaStream | null>(null);

  // ── Camera ──────────────────────────────────────────────────────────────────

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      setPhase('capturing');
    } catch {
      setError('Camera access denied. Please allow camera permissions and retry.');
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    if (phase !== 'capturing' || !streamRef.current || !videoRef.current) return;

    const video = videoRef.current;
    video.srcObject = streamRef.current;
    void video.play().catch(() => undefined);
  }, [phase]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // ── Capture & send to server ────────────────────────────────────────────────

  const captureAndAnalyse = useCallback(async () => {
    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    // Snapshot
    canvas.width  = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    const selfieDataUrl = canvas.toDataURL('image/jpeg', 0.95);
    stopCamera();
    setSelfieUrl(selfieDataUrl);
    setPhase('analysing');

    try {
      // Convert data URLs to Blobs for FormData
      const toBlob = async (dataUrl: string) => {
        const res = await fetch(dataUrl);
        return res.blob();
      };

      const [idBlob, selfieBlob] = await Promise.all([
        toBlob(idPhotoDataUrl),
        toBlob(selfieDataUrl),
      ]);

      const formData = new FormData();
      formData.append('idImage',     new File([idBlob],     'id.jpg',     { type: 'image/jpeg' }));
      formData.append('selfieImage', new File([selfieBlob], 'selfie.jpg', { type: 'image/jpeg' }));

      const res = await fetch('/api/kyc/face-match', { method: 'POST', body: formData });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Server error' }));
        throw new Error(err.error ?? 'Face match API failed');
      }

      const { token, score, passed, idFaceDetected, selfieFaceDetected } = await res.json() as {
        token: string;
        score: number;
        passed: boolean;
        idFaceDetected: boolean;
        selfieFaceDetected: boolean;
      };

      const matchResult: FaceMatchResult = {
        distance: 1 - score,
        score,
        passed,
        idFaceDetected,
        selfieFaceDetected,
      };

      setResult(matchResult);
      setPhase('done');

      if (passed) {
        onComplete(matchResult, selfieDataUrl, token);
      } else {
        // Stay on done screen — user sees fail result and can retry
      }
    } catch (err) {
      console.error('[SelfieCapture] analyse error:', err);
      setError(err instanceof Error ? err.message : 'Face analysis failed');
      setPhase('error');
    }
  }, [idPhotoDataUrl, stopCamera, onComplete]);

  const retry = useCallback(() => {
    setSelfieUrl(null);
    setResult(null);
    setError(null);
    setPhase('ready');
  }, []);

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="text-center">
        <h2 className="text-xl font-bold text-[#111827] mb-1">Step 2 — Selfie Face Match</h2>
        <p className="text-sm text-[#6B7280]">
          Your selfie is compared server-side — results are cryptographically signed.
        </p>
      </div>

      {/* Ready to capture */}
      {phase === 'ready' && (
        <Card>
          <CardBody className="flex flex-col items-center gap-4 py-10">
            <div className="w-16 h-16 rounded-[8px] bg-[#FFF0E6] flex items-center justify-center">
              <User className="w-8 h-8 text-[#FF8C42]" />
            </div>
            <p className="text-[#6B7280] text-sm text-center">
              Position your face clearly in front of the camera, in good lighting.
            </p>
            <Button onClick={startCamera} size="lg">
              <Camera className="w-4 h-4" /> Open Camera
            </Button>
          </CardBody>
        </Card>
      )}

      {/* Live camera */}
      {phase === 'capturing' && (
        <Card>
          <CardBody className="flex flex-col items-center gap-4">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full rounded-xl max-h-72 object-cover video-feed"
            />
            <canvas ref={canvasRef} className="hidden" />
            <span className="text-xs text-[#9CA3AF]">Make sure your full face is visible</span>
            <div className="flex gap-3">
              <Button onClick={captureAndAnalyse} size="lg">
                <Camera className="w-4 h-4" /> Capture Selfie
              </Button>
              <Button variant="ghost" onClick={() => { stopCamera(); setPhase('ready'); }}>
                Cancel
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Analysing */}
      {phase === 'analysing' && (
        <Card>
          <CardBody className="flex flex-col items-center gap-3 py-8">
            <RefreshCw className="w-8 h-8 text-[#111827] animate-spin" />
            <p className="text-[#111827] font-medium">Server is comparing faces…</p>
            <p className="text-[#9CA3AF] text-xs">Verified server-side — result is cryptographically signed</p>
          </CardBody>
        </Card>
      )}

      {/* Results */}
      {phase === 'done' && result && (
        <div className="space-y-4">
          {/* Side-by-side comparison */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col items-center gap-2">
              <img src={idPhotoDataUrl} alt="ID" className="w-full rounded-xl h-28 object-cover" />
              <span className="text-xs text-[#9CA3AF]">ID Photo</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <img src={selfieUrl!} alt="Selfie" className="w-full rounded-xl h-28 object-cover" />
              <span className="text-xs text-[#9CA3AF]">Selfie</span>
            </div>
          </div>

          <Card accent={result.passed ? 'success' : 'error'}>
            <CardBody className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[#111827] font-semibold">Match Score</span>
                <Badge variant={result.passed ? 'success' : 'error'}>
                  {result.passed ? 'PASS' : 'FAIL'}
                </Badge>
              </div>

              {/* Score bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>Face similarity</span>
                  <span>{(result.score * 100).toFixed(1)}%</span>
                </div>
                <div className="h-2 bg-[#E8E5DF] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      result.passed ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                    }`}
                    style={{ width: `${result.score * 100}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-[#9CA3AF]">
                  <span>Threshold: {(FACE_SCORE_THRESHOLD * 100).toFixed(0)}%</span>
                  <span>Euclidean dist: {result.distance.toFixed(3)}</span>
                </div>
              </div>

              <div className="flex gap-2 text-xs">
                {result.idFaceDetected
                  ? <Check className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                  : <X className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />}
                <span className="text-[#6B7280]">Face detected in ID photo</span>
              </div>
              <div className="flex gap-2 text-xs">
                {result.selfieFaceDetected
                  ? <Check className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                  : <X className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />}
                <span className="text-[#6B7280]">Face detected in selfie</span>
              </div>

              <div className="flex gap-3 pt-2">
                {result.passed ? (
                  <div className="flex-1 text-center text-sm text-[#22C55E] font-medium py-2">
                    ✓ Proceeding to liveness check…
                  </div>
                ) : (
                  <>
                    <Button variant="danger" onClick={retry} className="flex-1">
                      Retry Selfie
                    </Button>
                    <p className="text-xs text-[#9CA3AF] self-center">
                      Ensure good lighting and look directly at the camera.
                    </p>
                  </>
                )}
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Error */}
      {phase === 'error' && (
        <Card accent="error">
          <CardBody className="flex flex-col items-center gap-4 py-8">
            <AlertCircle className="w-8 h-8 text-[#EF4444]" />
            <p className="text-[#EF4444] text-sm text-center">{error}</p>
            <Button variant="outline" onClick={retry}>Try Again</Button>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
