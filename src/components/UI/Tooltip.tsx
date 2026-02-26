import { ReactNode, useState } from 'react';
import clsx from 'clsx';

interface TooltipProps {
  content: string;
  children: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
}

export function Tooltip({ content, children, position = 'top', delay = 300 }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [timeoutId, setTimeoutId] = useState<NodeJS.Timeout | null>(null);

  const handleMouseEnter = () => {
    const id = setTimeout(() => {
      setIsVisible(true);
    }, delay);
    setTimeoutId(id);
  };

  const handleMouseLeave = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    setIsVisible(false);
  };

  const positionClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  return (
    <div
      className="relative inline-block"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {children}
      {isVisible && (
        <div
          className={clsx(
            'absolute z-50 px-3 py-2 text-sm font-medium text-white bg-gray-900 rounded-lg shadow-yandex-hover whitespace-nowrap pointer-events-none',
            'before:content-[""] before:absolute before:border-4 before:border-transparent',
            positionClasses[position],
            position === 'top' && 'before:top-full before:left-1/2 before:-translate-x-1/2 before:border-t-gray-900',
            position === 'bottom' && 'before:bottom-full before:left-1/2 before:-translate-x-1/2 before:border-b-gray-900',
            position === 'left' && 'before:left-full before:top-1/2 before:-translate-y-1/2 before:border-l-gray-900',
            position === 'right' && 'before:right-full before:top-1/2 before:-translate-y-1/2 before:border-r-gray-900'
          )}
        >
          {content}
        </div>
      )}
    </div>
  );
}

