import { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { ProgressStage } from '@/components/UI/ProgressBar';

interface ProgressContextType {
  stages: ProgressStage[];
  overallProgress: number;
  currentStage?: string;
  isVisible: boolean;
  startProgress: (stageNames: string[]) => void;
  updateStage: (stageName: string, status: ProgressStage['status'], progress?: number) => void;
  completeStage: (stageName: string, duration?: number) => void;
  setStageError: (stageName: string) => void;
  resetProgress: () => void;
  hideProgress: () => void;
}

const ProgressContext = createContext<ProgressContextType | undefined>(undefined);

export function useProgress() {
  const context = useContext(ProgressContext);
  if (!context) {
    throw new Error('useProgress must be used within ProgressProvider');
  }
  return context;
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [stages, setStages] = useState<ProgressStage[]>([]);
  const [overallProgress, setOverallProgress] = useState(0);
  const [currentStage, setCurrentStage] = useState<string | undefined>();
  const [isVisible, setIsVisible] = useState(false);

  const startProgress = useCallback((stageNames: string[]) => {
    console.log('ProgressContext: startProgress вызван с этапами:', stageNames);
    const newStages: ProgressStage[] = stageNames.map((name) => ({
      name,
      status: 'pending' as const,
      progress: 0,
    }));
    setStages(newStages);
    setOverallProgress(0);
    setCurrentStage(undefined);
    setIsVisible(true);
    console.log('ProgressContext: isVisible установлен в true, stages:', newStages.length);
  }, []);

  const updateStage = useCallback(
    (stageName: string, status: ProgressStage['status'], progress: number = 0) => {
      setStages((prev) =>
        prev.map((stage) =>
          stage.name === stageName
            ? { ...stage, status, progress: Math.min(100, Math.max(0, progress)) }
            : stage
        )
      );

      if (status === 'running') {
        setCurrentStage(stageName);
      }

      // Обновляем общий прогресс
      setStages((prev) => {
        const totalStages = prev.length;
        const completedStages = prev.filter((s) => s.status === 'completed').length;
        const runningStage = prev.find((s) => s.status === 'running');
        const runningProgress = runningStage ? runningStage.progress / 100 : 0;

        const newOverallProgress =
          ((completedStages + runningProgress) / totalStages) * 100;
        setOverallProgress(newOverallProgress);
        return prev;
      });
    },
    []
  );

  const completeStage = useCallback((stageName: string, duration?: number) => {
    setStages((prev) =>
      prev.map((stage) =>
        stage.name === stageName
          ? { ...stage, status: 'completed' as const, progress: 100, duration }
          : stage
      )
    );

    // Обновляем общий прогресс
    setStages((prev) => {
      const totalStages = prev.length;
      const completedStages = prev.filter((s) => s.status === 'completed').length;
      const newOverallProgress = (completedStages / totalStages) * 100;
      setOverallProgress(newOverallProgress);
      return prev;
    });
  }, []);

  const setStageError = useCallback((stageName: string) => {
    setStages((prev) =>
      prev.map((stage) =>
        stage.name === stageName ? { ...stage, status: 'error' as const } : stage
      )
    );
  }, []);

  const resetProgress = useCallback(() => {
    setStages([]);
    setOverallProgress(0);
    setCurrentStage(undefined);
    setIsVisible(false);
  }, []);

  const hideProgress = useCallback(() => {
    setIsVisible(false);
  }, []);

  return (
    <ProgressContext.Provider
      value={{
        stages,
        overallProgress,
        currentStage,
        isVisible,
        startProgress,
        updateStage,
        completeStage,
        setStageError,
        resetProgress,
        hideProgress,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
}

