import { type ButtonHTMLAttributes, forwardRef } from 'react';
import { clsx } from 'clsx';

type Variant = 'primary' | 'accent' | 'outline' | 'ghost' | 'danger' | 'success';
type Size    = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?:    Size;
  loading?: boolean;
}

const base =
  'inline-flex items-center justify-center gap-2 font-medium rounded-[10px] text-sm select-none transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none';

const variants: Record<Variant, string> = {
  primary: 'bg-[#111827] text-white hover:bg-[#1f2937] active:scale-[0.98]',
  accent:  'bg-[#FF8C42] text-white hover:bg-[#e87d35] active:scale-[0.98]',
  outline: 'border border-[#E8E5DF] bg-white text-[#111827] hover:bg-[#F9F8F5] active:scale-[0.98]',
  ghost:   'text-[#6B7280] hover:bg-[#F9F8F5] hover:text-[#111827]',
  danger:  'bg-[#EF4444] text-white hover:bg-[#dc2626] active:scale-[0.98]',
  success: 'bg-[#22C55E] text-white hover:bg-[#16a34a] active:scale-[0.98]',
};

const sizes: Record<Size, string> = {
  sm:   'h-8 px-3 text-xs',
  md:   'h-9 px-4',
  lg:   'h-10 px-5 text-[15px]',
  icon: 'h-9 w-9 p-0',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading, children, disabled, className, ...rest }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(base, variants[variant], sizes[size], className)}
      {...rest}
    >
      {loading && (
        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
      )}
      {children}
    </button>
  ),
);

Button.displayName = 'Button';

