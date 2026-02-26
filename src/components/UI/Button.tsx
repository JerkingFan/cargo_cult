import { ButtonHTMLAttributes, ReactNode } from 'react';
import clsx from 'clsx';
import { Tooltip } from './Tooltip';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
  isLoading?: boolean;
  tooltip?: string;
}

export function Button({
  variant = 'primary',
  size = 'md',
  children,
  isLoading = false,
  className,
  disabled,
  tooltip,
  ...props
}: ButtonProps) {
  const button = (
    <button
      className={clsx(
        'inline-flex items-center justify-center rounded-xl font-semibold transition-all duration-300',
        'focus:outline-none focus:ring-2 focus:ring-offset-2 transform active:scale-95',
        {
          'bg-[linear-gradient(135deg,#0066ff_0%,#0052cc_100%)] text-white hover:bg-[linear-gradient(135deg,#3385ff_0%,#0066ff_100%)] focus:ring-yandex-blue shadow-premium hover:shadow-premium-hover hover:shadow-glow': variant === 'primary',
          'bg-white text-yandex-text border-2 border-yandex-grayBorder hover:border-yandex-blue hover:bg-yandex-grayLight focus:ring-yandex-grayBorder shadow-premium hover:shadow-premium-hover': variant === 'secondary',
          'bg-gradient-to-r from-red-600 to-red-700 text-white hover:from-red-700 hover:to-red-800 focus:ring-red-500 shadow-premium hover:shadow-premium-hover': variant === 'danger',
          'text-yandex-textSecondary hover:text-yandex-text hover:bg-yandex-grayLight focus:ring-yandex-grayBorder': variant === 'ghost',
          'px-3 py-2 text-sm': size === 'sm',
          'px-5 py-2.5 text-base': size === 'md',
          'px-6 py-3 text-lg': size === 'lg',
          'opacity-50 cursor-not-allowed': disabled || isLoading,
        },
        className
      )}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <svg
          className="animate-spin -ml-1 mr-2 h-4 w-4"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      )}
      {children}
    </button>
  );

  if (tooltip && !disabled && !isLoading) {
    return <Tooltip content={tooltip}>{button}</Tooltip>;
  }

  return button;
}

