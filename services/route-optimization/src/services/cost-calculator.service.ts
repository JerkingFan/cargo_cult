/**
 * Расчет стоимости решения для оптимизации
 */
import {
  RouteState,
  OptimizationSettings,
  DeliveryPoint,
  Vehicle,
  DistanceMatrix,
} from '../types/optimization.types';
import { timeToMinutes, getPriorityValue, getMaxDistanceFromDepot } from '../utils/helpers';
import { logger } from '../utils/logger';

// Кэш для вычислений стоимости
const costCache = new Map<string, number>();
const CACHE_SIZE_LIMIT = 1000;

/**
 * Очистка кэша при превышении лимита
 */
function clearCostCacheIfNeeded() {
  if (costCache.size > CACHE_SIZE_LIMIT) {
    const entries = Array.from(costCache.entries());
    const toDelete = entries.slice(0, Math.floor(entries.length / 2));
    toDelete.forEach(([key]) => costCache.delete(key));
  }
}

/**
 * Улучшенная целевая функция с учетом всех факторов
 * F(solution) = w₁·total_distance + w₂·total_time + w₃·imbalance + w₄·penalty
 */
export function calculateSolutionCost(
  routeStates: RouteState[],
  settings: OptimizationSettings,
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  useCache: boolean = true,
  matrix?: DistanceMatrix,
  depot?: DeliveryPoint
): number {
  if (routeStates.length === 0) return Infinity;
  
  // Создаем ключ для кэша
  if (useCache) {
    const cacheKey = routeStates
      .map(r => `${r.vehicleId}:${r.points.join(',')}:${r.totalDistance.toFixed(1)}:${r.totalTime}`)
      .join('|') + `:${JSON.stringify(settings)}`;
    
    if (costCache.has(cacheKey)) {
      return costCache.get(cacheKey)!;
    }
  }
  
  // Базовые веса
  const w1 = settings.minimizeDistance ? 0.3 : 0.0;
  const w2 = settings.minimizeTime ? 0.3 : 0.0;
  const w3 = settings.balanceLoad ? 0.2 : 0.0;
  const w4 = 0.2; // всегда учитываем штрафы
  
  let totalDistance = 0;
  let totalTime = 0;
  
  // Рассчитываем total_distance и total_time
  for (const route of routeStates) {
    totalDistance += route.totalDistance;
    totalTime += route.totalTime;
  }
  
  // Рассчитываем imbalance (дисбаланс загрузки)
  let imbalance = 0;
  if (settings.balanceLoad && routeStates.length > 1) {
    let sumLoad = 0;
    let sumTime = 0;
    const routeCount = routeStates.length;
    
    for (const route of routeStates) {
      sumLoad += route.currentLoad;
      sumTime += route.totalTime;
    }
    
    const avgLoad = sumLoad / routeCount;
    const avgTime = sumTime / routeCount;
    
    let loadVariance = 0;
    let timeVariance = 0;
    
    for (const route of routeStates) {
      const loadDiff = route.currentLoad - avgLoad;
      const timeDiff = route.totalTime - avgTime;
      
      loadVariance += loadDiff * loadDiff;
      timeVariance += timeDiff * timeDiff;
    }
    
    imbalance = (
      Math.sqrt(loadVariance / routeCount) / 1000 +
      Math.sqrt(timeVariance / routeCount) / 60
    );
  }
  
  // Рассчитываем penalty (штрафы за нарушения)
  let penalty = 0;
  
  for (const route of routeStates) {
    const vehicle = vehicles.find(v => v.id === route.vehicleId);
    if (!vehicle) continue;
    
    // Штраф за превышение временных окон
    for (let j = 1; j < route.points.length - 1; j++) {
      const pointId = route.points[j];
      const point = points.find(p => p.id === pointId);
      if (!point || point.type === 'depot') continue;
      
      const arrivalTime = route.arrivalTimes[j] || 0;
      const windowEnd = timeToMinutes(point.timeWindow.end);
      
      if (arrivalTime > windowEnd) {
        const violation = arrivalTime - windowEnd;
        penalty += violation * 100;
      }
      
      const windowStart = timeToMinutes(point.timeWindow.start);
      if (arrivalTime < windowStart) {
        const waitTime = windowStart - arrivalTime;
        if (waitTime > (settings.maxIdleTime || 30)) {
          penalty += (waitTime - (settings.maxIdleTime || 30)) * 10;
        }
      }
    }
    
    // Штраф за превышение емкости
    if (route.currentLoad > vehicle.capacity) {
      const overload = route.currentLoad - vehicle.capacity;
      penalty += overload * 1000;
    }
    if (route.currentVolume > vehicle.volume) {
      const overvolume = route.currentVolume - vehicle.volume;
      penalty += overvolume * 1000;
    }
    
    // Штраф за превышение времени работы водителя
    const maxDriverTimeMinutes = (settings.maxDriverTime || 8) * 60;
    if (route.totalTime > maxDriverTimeMinutes) {
      const overtime = route.totalTime - maxDriverTimeMinutes;
      penalty += overtime * 500;
    }
    
    // Штраф за слишком длинный маршрут
    const maxRouteLength = settings.maxRouteLength || 200;
    if (route.totalDistance > maxRouteLength) {
      const excessDistance = route.totalDistance - maxRouteLength;
      penalty += excessDistance * 2000;
    }
    
    // Штраф за слишком большое расстояние от депо
    if (matrix && depot) {
      const maxDistanceFromDepot = getMaxDistanceFromDepot(route.points, points, matrix, depot);
      if (maxDistanceFromDepot > 80) {
        const excessDistance = maxDistanceFromDepot - 80;
        penalty += excessDistance * 2000;
      } else if (maxDistanceFromDepot > 50) {
        const excessDistance = maxDistanceFromDepot - 50;
        penalty += excessDistance * 500;
      }
    }
  }
  
  // Итоговая стоимость
  const cost = w1 * totalDistance + 
               w2 * (totalTime / 60) +
               w3 * imbalance +
               w4 * (penalty / 1000);
  
  // Сохраняем в кэш
  if (useCache) {
    const cacheKey = routeStates
      .map(r => `${r.vehicleId}:${r.points.join(',')}:${r.totalDistance.toFixed(1)}:${r.totalTime}`)
      .join('|') + `:${JSON.stringify(settings)}`;
    costCache.set(cacheKey, cost);
    clearCostCacheIfNeeded();
  }
  
  return cost;
}

