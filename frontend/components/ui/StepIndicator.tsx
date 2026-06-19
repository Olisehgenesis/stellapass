import { clsx } from 'clsx';
import { Check } from 'lucide-react';
import type { KYCStep } from '@/types/kyc';

const STEPS: { id: KYCStep; label: string }[] = [
  { id: 'id-upload', label: 'Scan ID' },
  { id: 'selfie',    label: 'Selfie' },
  { id: 'liveness',  label: 'Liveness' },
  { id: 'decision',  label: 'Decision' },
  { id: 'zk-proof',  label: 'ZK Proof' },
  { id: 'minting',   label: 'Mint Pass' },
  { id: 'complete',  label: 'Done' },
];

const ORDER = STEPS.map((s) => s.id);

interface StepIndicatorProps {
  current: KYCStep;
}

export function StepIndicator({ current }: StepIndicatorProps) {
  const currentIdx = ORDER.indexOf(current);

  return (
    <div className="flex items-center gap-1 overflow-x-auto py-2 px-1">
      {STEPS.map(({ id, label }, idx) => {
        const done   = idx < currentIdx;
        const active = idx === currentIdx;

        return (
          <div key={id} className="flex items-center gap-1 shrink-0">
            {/* Step circle */}
            <div
              className={clsx(
                'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-150',
                done   && 'bg-[#22C55E] text-white',
                active && 'bg-[#111827] text-white ring-2 ring-[#111827]/20 ring-offset-2 ring-offset-[#FDFCF9]',
                !done && !active && 'bg-[#F3F4F6] text-[#9CA3AF]',
              )}
            >
              {done ? <Check className="w-4 h-4" /> : idx + 1}
            </div>

            {/* Label */}
            <span
              className={clsx(
                'text-xs hidden sm:block',
                active && 'text-[#111827] font-semibold',
                done   && 'text-[#22C55E]',
                !done && !active && 'text-[#9CA3AF]',
              )}
            >
              {label}
            </span>

            {/* Connector */}
            {idx < STEPS.length - 1 && (
              <div
                className={clsx(
                  'w-6 h-px mx-1 shrink-0',
                  done ? 'bg-[#22C55E]' : 'bg-[#E8E5DF]',
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
