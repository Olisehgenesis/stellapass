'use client';
// ─────────────────────────────────────────────────────────────────────────────
// IDScanner – Server-verified OCR + barcode extraction
// Image is sent to /api/kyc/scan-id which runs Tesseract server-side
// and returns a signed attestation JWT — cannot be spoofed in DevTools.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useRef, useCallback } from 'react';
import { Upload, Camera, RefreshCw, CheckCircle, AlertCircle, ScanLine } from 'lucide-react';
import { Button }     from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge }      from '@/components/ui/Badge';
import type { ExtractedIDData } from '@/types/kyc';
import { validateExtractedData, computeAge } from '@/lib/parsers';

interface IDScannerProps {
  onComplete: (data: ExtractedIDData, photoDataUrl: string, attestationToken: string) => void;
}

type ScanPhase = 'idle' | 'uploading' | 'ocr' | 'done' | 'error';

export function IDScanner({ onComplete }: IDScannerProps) {
  const [phase,         setPhase]         = useState<ScanPhase>('idle');
  const [progress,      setProgress]      = useState(0);
  const [previewUrl,    setPreviewUrl]    = useState<string | null>(null);
  const [frontPreview,  setFrontPreview]  = useState<string | null>(null);
  const [backPreview,   setBackPreview]   = useState<string | null>(null);
  const [frontFile,     setFrontFile]     = useState<File | null>(null);
  const [backFile,      setBackFile]      = useState<File | null>(null);
  const [documentType,  setDocumentType]  = useState<ExtractedIDData['documentType']>('passport');
  const [extracted,     setExtracted]     = useState<Partial<ExtractedIDData> | null>(null);
  const [editMode,      setEditMode]      = useState(false);
  const [edited,        setEdited]        = useState<Partial<ExtractedIDData>>({});
  const [statusMsg,     setStatusMsg]     = useState('');
  const [cameraActive,  setCameraActive]  = useState(false);
  const [attestToken,   setAttestToken]   = useState<string>('');

  const fileInputRef  = useRef<HTMLInputElement>(null);
  const backInputRef  = useRef<HTMLInputElement>(null);
  const videoRef      = useRef<HTMLVideoElement>(null);
  const canvasRef     = useRef<HTMLCanvasElement>(null);
  const streamRef     = useRef<MediaStream | null>(null);

  // ── Image ingestion — send to server API ────────────────────────────────────

  const processImages = useCallback(async (
    frontImage: File | Blob | null,
    backImage: File | Blob | null,
    frontDataUrl: string | null,
    backDataUrl: string | null,
  ) => {
    if (!frontImage) {
      setPhase('error');
      setStatusMsg('Please upload the front of your document before continuing.');
      return;
    }

    if (documentType !== 'passport' && !backImage) {
      setPhase('idle');
      setStatusMsg('Front uploaded. Please upload the back side to continue.');
      return;
    }

    setPreviewUrl(frontDataUrl ?? backDataUrl ?? null);
    setPhase('uploading');
    setProgress(15);
    setExtracted(null);
    setStatusMsg('Sending both sides to server OCR…');

    try {
      const formData = new FormData();
      formData.append('frontImage', frontImage instanceof File ? frontImage : new File([frontImage], 'front.jpg', { type: 'image/jpeg' }));
      if (backImage) {
        formData.append('backImage', backImage instanceof File ? backImage : new File([backImage], 'back.jpg', { type: 'image/jpeg' }));
      }

      setPhase('ocr');
      setProgress(40);
      setStatusMsg('Server is running OCR + barcode scan…');

      const res = await fetch('/api/kyc/scan-id', { method: 'POST', body: formData });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Server error' }));
        throw new Error(err.error ?? 'OCR API failed');
      }

      const { token, extracted: serverExtracted } = await res.json() as {
        token: string;
        extracted: Partial<ExtractedIDData>;
        valid: boolean;
      };

      setProgress(90);
      setStatusMsg('Done');
      setAttestToken(token);

      const merged: Partial<ExtractedIDData> = {
        documentType,
        country: 'UGA',
        ...serverExtracted,
      };
      setExtracted(merged);
      setEdited(merged);
      setPhase('done');
      if (!validateExtractedData(merged)) setEditMode(true);

    } catch (err) {
      console.error('[IDScanner] error:', err);
      setPhase('error');
      setStatusMsg(err instanceof Error ? err.message : 'Unknown error');
    }
  }, [documentType]);

  const handleImageSelection = useCallback((file: File | Blob, dataUrl: string, side: 'front' | 'back') => {
    const preparedFile = file instanceof File ? file : new File([file], `${side}.jpg`, { type: 'image/jpeg' });

    if (side === 'front') {
      setFrontPreview(dataUrl);
      setFrontFile(preparedFile);
    } else {
      setBackPreview(dataUrl);
      setBackFile(preparedFile);
    }

    const currentFront = side === 'front' ? preparedFile : frontFile;
    const currentBack = side === 'back' ? preparedFile : backFile;

    if (documentType === 'passport') {
      void processImages(preparedFile, null, dataUrl, null);
      return;
    }

    if (currentFront && currentBack) {
      void processImages(currentFront, currentBack, side === 'front' ? dataUrl : frontPreview ?? dataUrl, side === 'back' ? dataUrl : backPreview ?? null);
      return;
    }

    setPreviewUrl(dataUrl);
    setPhase('idle');
    setStatusMsg(side === 'front' ? 'Front uploaded. Please upload the back side to continue.' : 'Back uploaded. Please upload the front side to continue.');
  }, [backFile, backPreview, documentType, frontFile, frontPreview, processImages]);

  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        const dataUrl = ev.target.result as string;
        const side = e.target === backInputRef.current ? 'back' : 'front';
        handleImageSelection(file, dataUrl, side);
      }
    };
    reader.readAsDataURL(file);
  }, [handleImageSelection]);

  // ── Camera capture ──────────────────────────────────────────────────────────

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraActive(true);
    } catch (err) {
      console.error('[IDScanner] camera:', err);
    }
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  }, []);

  const captureFromCamera = useCallback(() => {
    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width  = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = canvas.toDataURL('image/jpeg');
      stopCamera();
      const side = documentType === 'passport' || !frontPreview ? 'front' : 'back';
      handleImageSelection(blob, url, side);
    }, 'image/jpeg', 0.95);
  }, [documentType, frontPreview, handleImageSelection, stopCamera]);

  // ── Confirmation ────────────────────────────────────────────────────────────

  const requiresBackSide = documentType !== 'passport';

  const handleConfirm = useCallback(() => {
    if (!frontPreview) {
      setStatusMsg('Please upload the front of your document before continuing.');
      setPhase('error');
      return;
    }

    if (requiresBackSide && !backPreview) {
      setStatusMsg('Please upload the back of your driver\'s licence or national ID before continuing.');
      setPhase('error');
      return;
    }

    const final = { ...extracted, ...edited, documentType } as Partial<ExtractedIDData>;
    if (!validateExtractedData(final)) {
      setStatusMsg('We could not extract all required fields from the document.');
      setPhase('error');
      return;
    }
    onComplete(final as ExtractedIDData, frontPreview, attestToken);
  }, [backPreview, documentType, edited, extracted, frontPreview, attestToken, onComplete]);

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="text-center">
        <h2 className="text-xl font-bold text-[#111827] mb-1">Step 1 — Scan Your ID</h2>
        <p className="text-sm text-[#6B7280]">
          Select your document type, upload the required sides, verify the extracted data, then continue to selfie and liveness.
        </p>
      </div>

      {/* Upload / camera zone */}
      {phase === 'idle' && !cameraActive && (
        <Card>
          <CardBody className="flex flex-col items-center gap-4 py-10">
            <div className="w-16 h-16 rounded-[8px] bg-[#FFF0E6] flex items-center justify-center">
              <ScanLine className="w-8 h-8 text-[#FF8C42]" />
            </div>
            <p className="text-[#6B7280] text-sm text-center max-w-xs">
              Passport: upload the front only. Driver&apos;s licence and national ID: upload the front and back.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {(['passport','driver_license','national_id'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setDocumentType(type);
                    setFrontPreview(null);
                    setBackPreview(null);
                    setFrontFile(null);
                    setBackFile(null);
                    setPreviewUrl(null);
                    setPhase('idle');
                    setExtracted(null);
                    setEdited({});
                    setAttestToken('');
                    setStatusMsg('');
                    setEditMode(false);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${documentType === type ? 'border-[#111827] bg-[#111827] text-white' : 'border-[#E8E5DF] bg-white text-[#111827]'}`}
                >
                  {type === 'passport' ? 'Passport' : type === 'driver_license' ? 'Driver\'s licence' : 'National ID'}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => fileInputRef.current?.click()}>
                <Upload className="w-4 h-4" /> Front Side
              </Button>
              <Button variant="outline" onClick={() => backInputRef.current?.click()}>
                <Upload className="w-4 h-4" /> Back Side
              </Button>
              <Button variant="ghost" onClick={startCamera}>
                <Camera className="w-4 h-4" /> Use Camera
              </Button>
            </div>
            <p className="text-xs text-[#9CA3AF] text-center">
              The front side is used for OCR and verification. The back side is only required for driver&apos;s licences and national IDs.
            </p>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
            <input ref={backInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
          </CardBody>
        </Card>
      )}

      {/* Camera feed */}
      {cameraActive && (
        <Card>
          <CardBody className="flex flex-col items-center gap-4">
            <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl max-h-64 object-cover" />
            <canvas ref={canvasRef} className="hidden" />
            <div className="flex gap-3">
              <Button onClick={captureFromCamera}><Camera className="w-4 h-4" /> Capture</Button>
              <Button variant="ghost" onClick={stopCamera}>Cancel</Button>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Preview + progress */}
      {previewUrl && phase !== 'idle' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {frontPreview && (
              <div className="rounded-xl border border-[#E8E5DF] bg-white p-2">
                <img src={frontPreview} alt="Front of ID" className="w-full h-24 rounded-lg object-cover" />
                <p className="mt-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]">Front</p>
              </div>
            )}
            {backPreview && (
              <div className="rounded-xl border border-[#E8E5DF] bg-white p-2">
                <img src={backPreview} alt="Back of ID" className="w-full h-24 rounded-lg object-cover" />
                <p className="mt-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]">Back</p>
              </div>
            )}
          </div>
          <div className="flex gap-4">
            <img src={previewUrl} alt="ID preview" className="w-32 h-20 rounded-xl object-cover shrink-0" />
            <div className="flex-1 space-y-3">
            <div className="flex items-center gap-2">
              {phase === 'error'
                ? <AlertCircle className="w-4 h-4 text-[#EF4444]" />
                : phase === 'done'
                ? <CheckCircle className="w-4 h-4 text-[#22C55E]" />
                : <RefreshCw   className="w-4 h-4 text-[#111827] animate-spin" />
              }
              <span className="text-sm text-[#6B7280]">{statusMsg}</span>
            </div>
            {phase !== 'done' && phase !== 'error' && (
              <div className="h-1.5 bg-[#E8E5DF] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#111827] rounded-full transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Extracted data + review form */}
      {phase === 'done' && extracted && (
        <Card accent="info">
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[#111827]">Extracted Data</h3>
              <div className="flex items-center gap-2">
                <Badge variant={validateExtractedData({ ...extracted, ...edited }) ? 'success' : 'warning'}>
                  {validateExtractedData({ ...extracted, ...edited }) ? 'Valid' : 'Incomplete'}
                </Badge>
                <Badge variant="info">Read-only</Badge>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {Object.entries({ ...extracted, ...edited }).map(([k, v]) => v && (
                <div key={k}>
                  <dt className="text-[#9CA3AF] text-xs uppercase tracking-wide">{k}</dt>
                  <dd className="text-[#111827] font-medium">{String(v)}</dd>
                </div>
              ))}
            </dl>

            {edited.dob && (
              <p className="text-xs text-[#9CA3AF]">
                Computed age: <span className="text-[#111827]">{computeAge(edited.dob as string)} years old</span>
              </p>
            )}

            <div className="flex gap-3 pt-2">
              <Button onClick={handleConfirm} className="flex-1">
                Confirm & Continue →
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setPhase('idle');
                  setPreviewUrl(null);
                  setFrontPreview(null);
                  setBackPreview(null);
                  setExtracted(null);
                  setEdited({});
                }}
              >
                Rescan
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      {phase === 'error' && (
        <Card accent="error">
          <CardBody className="text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-[#EF4444] mx-auto" />
            <p className="text-[#EF4444] text-sm">{statusMsg}</p>
            <Button variant="outline" onClick={() => { setPhase('idle'); setPreviewUrl(null); }}>
              Try Again
            </Button>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
