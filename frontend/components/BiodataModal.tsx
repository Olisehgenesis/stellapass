'use client';

import { useMemo, useState } from 'react';
import { Eye, Shield, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import type { ExtractedIDData } from '@/types/kyc';
import { createIdentityBundle, encodeIdentityBundle } from '@/lib/apps';

interface BiodataModalProps {
  open: boolean;
  onClose: () => void;
  idData: ExtractedIDData | null;
  onConfirm?: (bundle: string) => void;
}

export function BiodataModal({ open, onClose, idData, onConfirm }: BiodataModalProps) {
  const [revealed, setRevealed] = useState(false);

  const bundle = useMemo(() => createIdentityBundle({
    firstName: idData?.firstName,
    lastName: idData?.lastName,
    country: idData?.country,
    dob: idData?.dob,
    documentType: idData?.documentType,
    idNumber: idData?.idNumber,
    nationality: idData?.nationality,
    expiryDate: idData?.expiryDate,
    issueDate: idData?.issueDate,
    address: idData?.address,
    placeOfBirth: idData?.placeOfBirth,
  }), [idData]);

  const encoded = useMemo(() => encodeIdentityBundle(bundle), [bundle]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm flex items-center justify-center px-4">
      <Card className="w-full max-w-2xl">
        <CardBody className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-[#111827]">Verified biodata bundle</h3>
              <p className="text-sm text-[#6B7280]">A privacy-safe identity snapshot for compatible apps.</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-[#F3F4F6] flex items-center justify-center">
              <Shield className="w-5 h-5 text-[#FF8C42]" />
            </div>
          </div>

          <div className="rounded-[12px] border border-[#E8E5DF] bg-[#F9F8F5] p-4 space-y-2 text-sm text-[#111827]">
            <div className="flex justify-between"><span className="text-[#9CA3AF]">Document</span><span>{bundle.documentType}</span></div>
            <div className="flex justify-between"><span className="text-[#9CA3AF]">Name</span><span>{bundle.firstName} {bundle.lastName}</span></div>
            <div className="flex justify-between"><span className="text-[#9CA3AF]">DOB</span><span>{bundle.dob}</span></div>
            <div className="flex justify-between"><span className="text-[#9CA3AF]">Country</span><span>{bundle.country}</span></div>
            <div className="flex justify-between"><span className="text-[#9CA3AF]">ID number</span><span>{bundle.idNumber}</span></div>
            {revealed && (
              <>
                {bundle.nationality && <div className="flex justify-between"><span className="text-[#9CA3AF]">Nationality</span><span>{bundle.nationality}</span></div>}
                {bundle.expiryDate && <div className="flex justify-between"><span className="text-[#9CA3AF]">Expiry</span><span>{bundle.expiryDate}</span></div>}
                {bundle.address && <div className="flex justify-between"><span className="text-[#9CA3AF]">Address</span><span>{bundle.address}</span></div>}
              </>
            )}
          </div>

          <div className="rounded-[12px] border border-[#E8E5DF] bg-[#FFF7ED] p-3 text-xs text-[#6B7280]">
            <div className="flex items-center gap-2 mb-2 text-[#111827] font-semibold">
              <Sparkles className="w-4 h-4 text-[#FF8C42]" />
              Encrypted identity payload
            </div>
            <div className="font-mono break-all">{revealed ? encoded : `${encoded.slice(0, 80)}…`}</div>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setRevealed((v) => !v)} className="flex-1">
              <Eye className="w-4 h-4" /> {revealed ? 'Hide details' : 'Reveal details'}
            </Button>
            <Button onClick={() => { onConfirm?.(encoded); onClose(); }} className="flex-1">
              Use for apps
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
