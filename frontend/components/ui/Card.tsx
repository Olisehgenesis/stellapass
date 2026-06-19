import { type HTMLAttributes } from 'react';
import { clsx } from 'clsx';

type CardAccent = 'success' | 'error' | 'warning' | 'accent' | 'info';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  accent?: CardAccent;
}

const accentMap: Record<CardAccent, string> = {
  success: 'border-[#22C55E]/30',
  error:   'border-[#EF4444]/30',
  warning: 'border-[#F59E0B]/30',
  accent:  'border-[#FF8C42]/30',
  info:    'border-[#3B82F6]/30',
};

export function Card({ children, className, accent, ...rest }: CardProps) {
  return (
    <div
      className={clsx(
        'bg-white border rounded-[14px] shadow-[0_1px_4px_rgba(0,0,0,0.05)]',
        accent ? accentMap[accent] : 'border-[#E8E5DF]',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx('px-6 pt-5 pb-4 border-b border-[#E8E5DF]', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardBody({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx('px-6 py-5', className)} {...rest}>
      {children}
    </div>
  );
}

