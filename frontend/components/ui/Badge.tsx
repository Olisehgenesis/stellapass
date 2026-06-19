import { clsx } from 'clsx';

type Variant = 'default' | 'success' | 'error' | 'warning' | 'accent' | 'info' | 'muted';

interface BadgeProps {
  children: React.ReactNode;
  variant?: Variant;
  dot?:     boolean;
  className?: string;
}

const variantMap: Record<Variant, string> = {
  default: 'bg-[#F3F4F6] text-[#374151]',
  success: 'bg-[#DCFCE7] text-[#15803D]',
  error:   'bg-[#FEE2E2] text-[#B91C1C]',
  warning: 'bg-[#FEF3C7] text-[#B45309]',
  accent:  'bg-[#FFF0E6] text-[#C2611A]',
  info:    'bg-[#EFF6FF] text-[#1D4ED8]',
  muted:   'bg-[#F9F8F5] text-[#6B7280]',
};

const dotMap: Record<Variant, string> = {
  default: 'bg-[#9CA3AF]',
  success: 'bg-[#22C55E]',
  error:   'bg-[#EF4444]',
  warning: 'bg-[#F59E0B]',
  accent:  'bg-[#FF8C42]',
  info:    'bg-[#3B82F6]',
  muted:   'bg-[#D1D5DB]',
};

export function Badge({ children, variant = 'default', dot, className }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium',
        variantMap[variant],
        className,
      )}
    >
      {dot && <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', dotMap[variant])} />}
      {children}
    </span>
  );
}

