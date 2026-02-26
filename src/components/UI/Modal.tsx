import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';
import clsx from 'clsx';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  size = 'md',
}: ModalProps) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black bg-opacity-40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={clsx(
          'bg-white rounded-2xl shadow-premium-hover max-h-[90vh] overflow-auto',
          'relative border-2 border-yandex-grayBorder animate-scale-in z-[10000]',
          {
            'w-full max-w-sm': size === 'sm',
            'w-full max-w-md': size === 'md',
            'w-full max-w-2xl': size === 'lg',
            'w-full max-w-4xl': size === 'xl',
          }
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || onClose !== undefined) && (
          <div className="flex items-center justify-between px-6 py-6 border-b-2 border-yandex-grayBorder bg-gradient-to-r from-blue-50 to-white">
            {title && (
              <h2 className="text-2xl font-bold text-yandex-text bg-gradient-to-r from-yandex-blue to-blue-600 bg-clip-text text-transparent">{title}</h2>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="p-2 hover:bg-yandex-grayLight rounded-xl transition-all duration-300 text-yandex-textSecondary hover:text-yandex-text hover:scale-110"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

