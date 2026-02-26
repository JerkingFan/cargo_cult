import { CheckCircle, Loader2 } from 'lucide-react';
import clsx from 'clsx';

export interface ProgressStage {
  name: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  progress: number; // 0-100
  duration?: number; // время выполнения в мс
}

interface ProgressBarProps {
  stages: ProgressStage[];
  currentStage?: string;
  overallProgress: number; // 0-100
  isVisible: boolean;
  onClose?: () => void;
}

export function ProgressBar({
  stages,
  currentStage,
  overallProgress,
  isVisible,
  onClose,
}: ProgressBarProps) {
  // Отладка
  console.log('ProgressBar render:', { 
    isVisible, 
    stagesCount: stages.length, 
    overallProgress,
    stages: stages.map(s => ({ name: s.name, status: s.status }))
  });
  
  if (!isVisible || stages.length === 0) {
    console.log('ProgressBar скрыт:', { isVisible, stagesCount: stages.length });
    return null;
  }

  const getStageIcon = (stage: ProgressStage) => {
    switch (stage.status) {
      case 'completed':
        return <CheckCircle className="w-5 h-5 text-green-600" />;
      case 'running':
        return <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />;
      case 'error':
        return <div className="w-5 h-5 rounded-full bg-red-600" />;
      default:
        return <div className="w-5 h-5 rounded-full border-2 border-gray-300" />;
    }
  };

  const formatDuration = (ms?: number) => {
    if (!ms) return '';
    if (ms < 1000) return `${ms} мс`;
    return `${(ms / 1000).toFixed(1)} сек`;
  };

  return (
    <div 
      className="fixed bottom-4 right-4 z-[99999] bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 p-4 min-w-[400px] max-w-[500px]"
      style={{ zIndex: 99999 }}
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
          Расчет маршрутов
        </h3>
        {onClose && (
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            ✕
          </button>
        )}
      </div>

      {/* Общий прогресс */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-gray-600 dark:text-gray-400">
            Общий прогресс
          </span>
          <span className="text-xs font-medium text-gray-900 dark:text-white">
            {Math.round(overallProgress)}%
          </span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
          <div
            className="bg-blue-600 h-2 rounded-full transition-all duration-300"
            style={{ width: `${overallProgress}%` }}
          />
        </div>
      </div>

      {/* Этапы */}
      <div className="space-y-2">
        {stages.map((stage) => (
          <div
            key={stage.name}
            className={clsx(
              'flex items-center gap-3 p-2 rounded',
              stage.status === 'running' && 'bg-blue-50 dark:bg-blue-900/20',
              stage.status === 'completed' && 'bg-green-50 dark:bg-green-900/20',
              stage.status === 'error' && 'bg-red-50 dark:bg-red-900/20'
            )}
          >
            {getStageIcon(stage)}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <span
                  className={clsx(
                    'text-xs font-medium',
                    stage.status === 'running' && 'text-blue-700 dark:text-blue-300',
                    stage.status === 'completed' && 'text-green-700 dark:text-green-300',
                    stage.status === 'error' && 'text-red-700 dark:text-red-300',
                    stage.status === 'pending' && 'text-gray-500 dark:text-gray-400'
                  )}
                >
                  {stage.name}
                </span>
                {stage.duration && (
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {formatDuration(stage.duration)}
                  </span>
                )}
              </div>
              {stage.status === 'running' && stage.progress > 0 && (
                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1">
                  <div
                    className="bg-blue-600 h-1 rounded-full transition-all duration-300"
                    style={{ width: `${stage.progress}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {currentStage && (
        <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
          <p className="text-xs text-gray-600 dark:text-gray-400">
            Текущий этап: <span className="font-medium">{currentStage}</span>
          </p>
        </div>
      )}
    </div>
  );
}

