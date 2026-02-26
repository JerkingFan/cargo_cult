/**
 * Tabu Search для локального улучшения решения
 */
import {
  RouteState,
  DeliveryPoint,
  Vehicle,
  OptimizationSettings,
  DistanceMatrix,
} from '../types/optimization.types';
import {
  recalculateArrivalTimes,
} from '../utils/helpers';
import { calculateSolutionCost } from './cost-calculator.service';
import { logger } from '../utils/logger';

/**
 * Tabu Search для локального улучшения решения
 */
export function tabuSearch(
  initialSolution: RouteState[],
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint,
  maxIterationsOverride?: number
): RouteState[] {
  let current = initialSolution.map(route => ({ ...route }));
  let best = initialSolution.map(route => ({ ...route }));
  let bestCost = calculateSolutionCost(best, settings, points, vehicles, true, matrix, depot);
  
  const tabuList: Set<string> = new Set();
  const tabuTenure = 10;
  const pointCount = points.filter(p => p.type !== 'depot').length;
  const maxIterations = maxIterationsOverride ?? Math.min(
    Math.max(100, Math.floor(pointCount * 5)),
    300
  );
  
  let noImprovementCount = 0;
  const maxNoImprovement = Math.max(30, Math.floor(maxIterations / 5));
  
  logger.info(`Tabu Search: Starting local improvement (${maxIterations} iterations, ${pointCount} points)`);
  
  // Функция для получения сигнатуры перемещения
  const getMoveSignature = (solution: RouteState[]): string => {
    return solution.map(route => route.points.join(',')).join('|');
  };
  
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    if (noImprovementCount >= maxNoImprovement) {
      logger.info(`Tabu Search: Early termination at iteration ${iteration + 1} (no improvement for ${noImprovementCount} iterations)`);
      break;
    }
    
    let bestNeighbor: RouteState[] | null = null;
    let bestNeighborCost = Infinity;
    let bestMove: string | null = null;
    
    // 2-opt внутри маршрутов
    for (let rIdx = 0; rIdx < current.length; rIdx++) {
      const route = current[rIdx];
      if (route.points.length <= 3) continue;
      
      for (let i = 1; i < route.points.length - 2; i++) {
        for (let j = i + 1; j < route.points.length - 1; j++) {
          // 2-opt swap
          const newRoute: RouteState = {
            ...route,
            points: [
              ...route.points.slice(0, i),
              ...route.points.slice(i, j + 1).reverse(),
              ...route.points.slice(j + 1)
            ]
          };
          
          // Пересчитываем времена прибытия
          const vehicle = vehicles.find(v => v.id === route.vehicleId);
          if (vehicle) {
            newRoute.arrivalTimes = recalculateArrivalTimes(
              newRoute.points,
              [],
              0,
              null,
              0,
              points,
              vehicle,
              settings,
              matrix,
              depot
            );
          }
          
          // Пересчитываем загрузку и расстояние
          let newLoad = 0;
          let newVolume = 0;
          let newDistance = 0;
          
          for (let k = 0; k < newRoute.points.length - 1; k++) {
            const fromId = newRoute.points[k];
            const toId = newRoute.points[k + 1];
            const fromPoint = points.find(p => p.id === fromId) || depot;
            const toPoint = points.find(p => p.id === toId) || depot;
            
            if (fromPoint && fromPoint.type !== 'depot') {
              newLoad += fromPoint.cargo.weight;
              newVolume += fromPoint.cargo.volume;
            }
            
            const distance = matrix.distances.get(`${fromPoint.id}-${toPoint.id}`) || 0;
            newDistance += distance;
          }
          
          newRoute.currentLoad = newLoad;
          newRoute.currentVolume = newVolume;
          newRoute.totalDistance = newDistance;
          
          const totalTime = newRoute.arrivalTimes[newRoute.arrivalTimes.length - 1] - (newRoute.arrivalTimes[0] || 0);
          newRoute.totalTime = totalTime;
          
          const newSolution = [...current];
          newSolution[rIdx] = newRoute;
          
          const moveSig = getMoveSignature(newSolution);
          const cost = calculateSolutionCost(newSolution, settings, points, vehicles, false, matrix, depot);
          
          // Aspiration criterion: принимаем если лучше лучшего решения
          if (cost < bestCost || !tabuList.has(moveSig)) {
            if (cost < bestNeighborCost) {
              bestNeighbor = newSolution.map(route => ({ ...route }));
              bestNeighborCost = cost;
              bestMove = moveSig;
            }
          }
        }
      }
    }
    
    // Обновление
    if (bestNeighbor && bestMove) {
      current = bestNeighbor;
      tabuList.add(bestMove);
      
      if (tabuList.size > tabuTenure) {
        const firstMove = Array.from(tabuList)[0];
        tabuList.delete(firstMove);
      }
      
      if (bestNeighborCost < bestCost) {
        best = bestNeighbor.map(route => ({ ...route }));
        const improvement = ((bestCost - bestNeighborCost) / bestCost * 100).toFixed(2);
        logger.info(`Tabu Search: Iteration ${iteration + 1}, improvement: ${bestCost.toFixed(2)} -> ${bestNeighborCost.toFixed(2)} (${improvement}%)`);
        bestCost = bestNeighborCost;
        noImprovementCount = 0;
      } else {
        noImprovementCount++;
      }
    } else {
      noImprovementCount++;
      if (noImprovementCount >= maxNoImprovement) {
        break;
      }
    }
  }
  
  return best;
}

