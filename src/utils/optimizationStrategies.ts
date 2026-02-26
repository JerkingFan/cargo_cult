import { OptimizationStrategy, OptimizationSettings } from '@/types';

/**
 * Конфигурация стратегий оптимизации
 */
export interface StrategyConfig {
  name: OptimizationStrategy;
  maxTime: number; // максимальное время выполнения в мс
  useClarkeWright: boolean;
  useLNS: boolean;
  useTabuSearch: boolean;
  useBalanceLoad: boolean;
  lnsIterations: (pointCount: number) => number;
  tabuIterations: (pointCount: number) => number;
  clusteringAlgorithm: 'kmeans' | 'geographic' | 'combinatorial';
  description: string;
}

/**
 * Стратегии оптимизации
 */
export const OPTIMIZATION_STRATEGIES: Record<OptimizationStrategy, StrategyConfig> = {
  FASTEST: {
    name: 'FASTEST',
    maxTime: 1000, // 1 секунда
    useClarkeWright: true,
    useLNS: false, // Пропускаем LNS для скорости
    useTabuSearch: false,
    useBalanceLoad: false,
    lnsIterations: () => 0,
    tabuIterations: () => 0,
    clusteringAlgorithm: 'geographic', // Простая географическая кластеризация
    description: 'Быстрое решение для небольших задач (< 30 точек)'
  },
  BALANCED: {
    name: 'BALANCED',
    maxTime: 5000, // 5 секунд
    useClarkeWright: true,
    useLNS: true,
    useTabuSearch: false, // Пропускаем Tabu для баланса
    useBalanceLoad: true,
    lnsIterations: (pointCount) => Math.min(400, Math.max(200, Math.floor(pointCount * 10))),
    tabuIterations: () => 0,
    clusteringAlgorithm: 'combinatorial', // Комбинаторное распределение
    description: 'Баланс скорости и качества (рекомендуется)'
  },
  OPTIMAL: {
    name: 'OPTIMAL',
    maxTime: 30000, // 30 секунд
    useClarkeWright: true,
    useLNS: true,
    useTabuSearch: true,
    useBalanceLoad: true,
    lnsIterations: (pointCount) => Math.min(1000, Math.max(400, Math.floor(pointCount * 20))),
    tabuIterations: (pointCount) => Math.min(800, Math.max(200, Math.floor(pointCount * 10))),
    clusteringAlgorithm: 'combinatorial', // Комбинаторное распределение
    description: 'Максимальное качество решения (для важных задач)'
  }
};

/**
 * Выбор стратегии в зависимости от размера задачи и настроек
 */
export function selectOptimizationStrategy(
  pointCount: number,
  settings?: OptimizationSettings
): OptimizationStrategy {
  // Если пользователь явно указал стратегию
  if (settings?.strategy) {
    return settings.strategy;
  }
  
  // Автоматический выбор на основе размера задачи
  if (pointCount <= 20) {
    return 'FASTEST';
  } else if (pointCount <= 100) {
    return 'BALANCED';
  } else {
    return 'OPTIMAL';
  }
}

/**
 * Получение конфигурации стратегии
 */
export function getStrategyConfig(strategy: OptimizationStrategy): StrategyConfig {
  return OPTIMIZATION_STRATEGIES[strategy];
}

/**
 * Адаптивный выбор алгоритма кластеризации
 */
export function selectClusteringAlgorithm(
  _points: Array<{ coordinates: [number, number] }>,
  strategy: OptimizationStrategy
): 'kmeans' | 'geographic' | 'combinatorial' {
  const config = OPTIMIZATION_STRATEGIES[strategy];
  return config.clusteringAlgorithm;
}

