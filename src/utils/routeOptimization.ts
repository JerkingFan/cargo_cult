/**
 * @deprecated Этот файл больше не используется.
 * Логика оптимизации маршрутов перенесена в Route Optimization Service.
 * Используйте API Gateway для вызова оптимизации: POST /api/optimize
 * 
 * Этот файл оставлен для справки и может быть удален в будущем.
 */

import { DeliveryPoint, Vehicle, Route, OptimizationSettings } from '@/types';
import {
  approximateCostWithChernoff,
  computeAdaptiveWeights,
  toRouteEvolutionState,
  OptimizationContext,
} from './chernoffApproximations';
import { combinatorialDistribution } from './combinatorialDistribution';
import {
  selectOptimizationStrategy,
  getStrategyConfig,
} from './optimizationStrategies';

/**
 * Кэш для вычислений стоимости (для ускорения)
 */
const costCache = new Map<string, number>();
const CACHE_SIZE_LIMIT = 1000; // Максимальный размер кэша

/**
 * Очистка кэша при превышении лимита
 */
function clearCostCacheIfNeeded() {
  if (costCache.size > CACHE_SIZE_LIMIT) {
    // Удаляем 50% старых записей
    const entries = Array.from(costCache.entries());
    const toDelete = entries.slice(0, Math.floor(entries.length / 2));
    toDelete.forEach(([key]) => costCache.delete(key));
  }
}

/**
 * Интерфейс для маршрута в процессе оптимизации
 */
interface RouteState {
  vehicleId: string;
  points: string[]; // IDs точек в порядке посещения
  currentLoad: number; // текущая загрузка в кг
  currentVolume: number; // текущий объем в м³
  arrivalTimes: number[]; // время прибытия на каждую точку (в минутах от начала дня)
  totalDistance: number;
  totalTime: number;
}

/**
 * Интерфейс для расчета стоимости вставки
 */
interface InsertionCost {
  cost: number;
  position: number;
  vehicleIndex: number;
  arrivalTime: number;
  waitTime: number;
  distanceDelta: number;
  timeDelta: number;
}

/**
 * Приоритет точек для сортировки
 */
function getPriorityValue(priority: 'low' | 'medium' | 'high'): number {
  switch (priority) {
    case 'high': return 3;
    case 'medium': return 2;
    case 'low': return 1;
    default: return 1;
  }
}

/**
 * Конвертация времени HH:mm в минуты от начала дня
 */
function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Конвертация минут в формат HH:mm
 */
function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

/**
 * Получение депо (базы) из списка точек
 */
function getDepot(points: DeliveryPoint[]): DeliveryPoint | null {
  return points.find(p => p.type === 'depot') || null;
}

/**
 * Кэш для расстояний и времен движения
 */
interface DistanceMatrix {
  distances: Map<string, number>;
  travelTimes: Map<string, number>;
}

/**
 * Создание матрицы расстояний для всех точек (быстрый вариант с прямыми расстояниями)
 */
function createDistanceMatrixFast(points: DeliveryPoint[]): DistanceMatrix {
  const distances = new Map<string, number>();
  const travelTimes = new Map<string, number>();
  const avgSpeed = 40; // км/ч в городе
  
  for (let i = 0; i < points.length; i++) {
    for (let j = 0; j < points.length; j++) {
      if (i === j) {
        distances.set(`${points[i].id}-${points[j].id}`, 0);
        travelTimes.set(`${points[i].id}-${points[j].id}`, 0);
      } else {
        const distance = calculateStraightDistance(
          points[i].coordinates,
          points[j].coordinates
        );
        const travelTime = Math.ceil((distance / avgSpeed) * 60); // минуты
        
        distances.set(`${points[i].id}-${points[j].id}`, distance);
        travelTimes.set(`${points[i].id}-${points[j].id}`, travelTime);
      }
    }
  }
  
  return { distances, travelTimes };
}

/**
 * Получение расстояния между двумя точками (км) с кэшированием
 */
function getDistance(
  from: DeliveryPoint,
  to: DeliveryPoint,
  matrix: DistanceMatrix
): number {
  if (from.id === to.id) return 0;
  return matrix.distances.get(`${from.id}-${to.id}`) || calculateStraightDistance(from.coordinates, to.coordinates);
}

/**
 * Получение времени движения между точками (минуты) с кэшированием
 */
function getTravelTime(
  from: DeliveryPoint,
  to: DeliveryPoint,
  _startTime: number, // время старта в минутах (не используется в быстром варианте)
  matrix: DistanceMatrix
): number {
  if (from.id === to.id) return 0;
  return matrix.travelTimes.get(`${from.id}-${to.id}`) || Math.ceil((calculateStraightDistance(from.coordinates, to.coordinates) / 40) * 60);
}

/**
 * Вычисление прямого расстояния (fallback)
 */
function calculateStraightDistance(
  coord1: [number, number],
  coord2: [number, number]
): number {
  const R = 6371; // Радиус Земли в км
  const [lat1, lon1] = coord1;
  const [lat2, lon2] = coord2;

  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Проверка допустимости времени для всех точек маршрута после вставки
 */
function checkTimeFeasibility(
  routeState: RouteState,
  insertPosition: number,
  newPoint: DeliveryPoint,
  newArrivalTime: number,
  points: DeliveryPoint[],
  _settings: OptimizationSettings
): boolean {
  const timeWindowEnd = timeToMinutes(newPoint.timeWindow.end);
  
  // Проверка временного окна новой точки
  if (newArrivalTime > timeWindowEnd) {
    return false;
  }
  
  // Проверка времени для последующих точек в маршруте
  for (let i = insertPosition + 1; i < routeState.points.length; i++) {
    const pointId = routeState.points[i];
    const point = points.find(p => p.id === pointId);
    if (!point) continue;
    
    // Упрощенная проверка - используем текущее время прибытия
    // В реальной версии нужно пересчитать время с учетом новой точки
    const currentArrival = routeState.arrivalTimes[i];
    if (currentArrival === undefined) continue;
    const pointWindowEnd = timeToMinutes(point.timeWindow.end);
    
    // Если время сдвинулось слишком сильно, маршрут недопустим
    if (currentArrival > pointWindowEnd) {
      return false;
    }
  }
  
  return true;
}

/**
 * Расчет стоимости вставки точки в маршрут (синхронная версия с кэшем)
 */
function calculateInsertionCost(
  routeState: RouteState,
  insertPosition: number,
  newPoint: DeliveryPoint,
  vehicle: Vehicle,
  points: DeliveryPoint[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix
): InsertionCost | null {
  if (insertPosition < 0 || insertPosition >= routeState.points.length) {
    return null;
  }
  
  const prevPointId = routeState.points[insertPosition];
  
  // Если это последняя позиция, следующая точка не определена (будет добавлена при вставке)
  // Для расчета стоимости используем текущую точку как следующую
  let nextPointId: string | undefined = routeState.points[insertPosition + 1];
  
  const prevPoint = points.find(p => p.id === prevPointId);
  // Если нет следующей точки, используем предыдущую для упрощения расчета
  const nextPoint = nextPointId ? points.find(p => p.id === nextPointId) : prevPoint;
  
  if (!prevPoint) return null;
  
  // Проверка ограничений по емкости
  if (routeState.currentLoad + newPoint.cargo.weight > vehicle.capacity) {
    return null;
  }
  if (routeState.currentVolume + newPoint.cargo.volume > vehicle.volume) {
    return null;
  }
  
  // Расчет времени прибытия
  const currentTime = routeState.arrivalTimes[insertPosition] || 0;
  const travelTime = getTravelTime(prevPoint, newPoint, currentTime, matrix);
  let arrivalTime = currentTime + travelTime;
  
  const timeWindowStart = timeToMinutes(newPoint.timeWindow.start);
  const timeWindowEnd = timeToMinutes(newPoint.timeWindow.end);
  
  // Обработка ожидания
  let waitTime = 0;
  if (arrivalTime < timeWindowStart) {
    waitTime = timeWindowStart - arrivalTime;
    // Смягчаем проверку ожидания - разрешаем ожидание до 2 часов если maxIdleTime слишком мал
    const maxAllowedWait = Math.max(settings.maxIdleTime, 120); // минимум 2 часа
    if (waitTime > maxAllowedWait) {
      return null; // Слишком долгое ожидание
    }
    arrivalTime = timeWindowStart;
  }
  
  // Проверка временного окна - смягчаем если strictTimeWindows выключен
  if (settings.strictTimeWindows && arrivalTime > timeWindowEnd) {
    return null; // Опоздание при строгих окнах
  } else if (!settings.strictTimeWindows && arrivalTime > timeWindowEnd + 60) {
    // При нестрогих окнах разрешаем опоздание до 1 часа с большим штрафом
    return null; // Слишком большое опоздание
  }
  
  // Проверка допустимости для последующих точек - смягчаем если strictTimeWindows выключен
  const serviceTime = settings.loadingTime;
  const newTimeAfterService = arrivalTime + serviceTime;
  
  if (settings.strictTimeWindows && !checkTimeFeasibility(routeState, insertPosition, newPoint, newTimeAfterService, points, settings)) {
    return null;
  }
  // При нестрогих окнах пропускаем проверку или делаем ее мягче
  
  // Расчет изменения расстояния и времени (синхронно из кэша)
  const distancePrevToNew = getDistance(prevPoint, newPoint, matrix);
  const distanceNewToNext = nextPoint ? getDistance(newPoint, nextPoint, matrix) : 0;
  const distancePrevToNext = nextPoint ? getDistance(prevPoint, nextPoint, matrix) : 0;
  
  const timePrevToNew = getTravelTime(prevPoint, newPoint, currentTime, matrix);
  const timeNewToNext = nextPoint ? getTravelTime(newPoint, nextPoint, arrivalTime + serviceTime, matrix) : 0;
  const timePrevToNext = nextPoint ? getTravelTime(prevPoint, nextPoint, currentTime, matrix) : 0;
  
  const distanceDelta = distancePrevToNew + distanceNewToNext - distancePrevToNext;
  const timeDelta = timePrevToNew + timeNewToNext - timePrevToNext + serviceTime;
  
  // Штрафы за опоздание/раннее прибытие
  const earlyPenalty = Math.max(0, timeWindowStart - arrivalTime) * 0.1;
  const latePenalty = Math.max(0, arrivalTime - timeWindowEnd) * 10; // Большой штраф за опоздание
  
  // Приоритетный штраф
  const priorityPenalty = getPriorityValue(newPoint.priority) === 3 ? 0 : 5;
  
  // Весовые коэффициенты
  const α = 0.4; // расстояние
  const β = 0.4; // время
  const γ = 0.2; // штрафы
  
  const cost = α * distanceDelta + β * timeDelta + γ * (earlyPenalty + latePenalty + priorityPenalty);
  
  return {
    cost,
    position: insertPosition,
    vehicleIndex: -1, // будет установлено позже
    arrivalTime,
    waitTime,
    distanceDelta,
    timeDelta
  };
}

/**
 * Сортировка точек для вставки (не используется, оставлено для возможного будущего использования)
 * @deprecated Не используется, оставлено для возможного будущего использования
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any, @typescript-eslint/ban-ts-comment
// @ts-ignore
function _sortPointsForInsertion(_points: DeliveryPoint[]): any {
  return [..._points]
    .filter(p => p.type !== 'depot')
    .sort((a, b) => {
      // 1. По приоритету (high > medium > low)
      const priorityDiff = getPriorityValue(b.priority) - getPriorityValue(a.priority);
      if (priorityDiff !== 0) return priorityDiff;
      
      // 2. По жесткости временного окна (более узкие первыми)
      const windowA = timeToMinutes(a.timeWindow.end) - timeToMinutes(a.timeWindow.start);
      const windowB = timeToMinutes(b.timeWindow.end) - timeToMinutes(b.timeWindow.start);
      if (windowA !== windowB) return windowA - windowB;
      
      // 3. По времени открытия окна
      const startA = timeToMinutes(a.timeWindow.start);
      const startB = timeToMinutes(b.timeWindow.start);
      return startA - startB;
    });
}

/**
 * Пересчет времени прибытия для всех точек маршрута после вставки (синхронная версия)
 */
function recalculateArrivalTimes(
  routePoints: string[],
  arrivalTimes: number[],
  insertPosition: number,
  newPoint: DeliveryPoint | null,
  newArrivalTime: number,
  points: DeliveryPoint[],
  _vehicle: Vehicle,
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint
): number[] {
  const newArrivalTimes = [...arrivalTimes];
  const serviceTime = settings.loadingTime;
  
  // Если вставляем новую точку
  if (newPoint) {
    // Вставляем время прибытия на новую точку
    newArrivalTimes.splice(insertPosition + 1, 0, newArrivalTime);
    
    const timeWindowStart = timeToMinutes(newPoint.timeWindow.start);
    let currentTime = Math.max(newArrivalTime, timeWindowStart) + serviceTime;
    
    // Пересчет времени для всех последующих точек
    for (let i = insertPosition + 2; i < routePoints.length; i++) {
      const pointId = routePoints[i];
      const point = (pointId === depot.id) ? depot : points.find(p => p.id === pointId);
      if (!point) continue;
      
      const prevPointId = routePoints[i - 1];
      const prevPoint = (prevPointId === depot.id) ? depot : points.find(p => p.id === prevPointId);
      if (!prevPoint) continue;
      
      const travelTime = getTravelTime(prevPoint, point, currentTime, matrix);
      let arrivalTime = currentTime + travelTime;
      
      const pointWindowStart = timeToMinutes(point.timeWindow.start);
      const pointWindowEnd = timeToMinutes(point.timeWindow.end);
      
      // Обработка ожидания
      if (arrivalTime < pointWindowStart) {
        arrivalTime = pointWindowStart;
      }
      
      // Проверка временного окна
      if (arrivalTime > pointWindowEnd) {
        // Если опоздание, используем старое время если оно было
        const oldTime = newArrivalTimes[i];
        if (oldTime && oldTime <= pointWindowEnd) {
          arrivalTime = oldTime;
        }
      }
      
      newArrivalTimes[i] = arrivalTime;
      currentTime = Math.max(arrivalTime, pointWindowStart) + serviceTime;
    }
  } else {
    // Пересчет времени для всех точек (без вставки новой)
    let currentTime = arrivalTimes[0] || timeToMinutes('06:00');
    
    for (let i = 1; i < routePoints.length; i++) {
      const pointId = routePoints[i];
      const point = (pointId === depot.id) ? depot : points.find(p => p.id === pointId);
      if (!point) continue;
      
      const prevPointId = routePoints[i - 1];
      const prevPoint = (prevPointId === depot.id) ? depot : points.find(p => p.id === prevPointId);
      if (!prevPoint) continue;
      
      const travelTime = getTravelTime(prevPoint, point, currentTime, matrix);
      let arrivalTime = currentTime + travelTime;
      
      const pointWindowStart = timeToMinutes(point.timeWindow.start);
      
      if (arrivalTime < pointWindowStart) {
        arrivalTime = pointWindowStart;
      }
      
      newArrivalTimes[i] = arrivalTime;
      currentTime = Math.max(arrivalTime, pointWindowStart) + serviceTime;
    }
  }
  
  return newArrivalTimes;
}

/**
 * ============================================
 * Clarke-Wright Savings Algorithm с модификациями
 * ============================================
 */

interface SavingsPair {
  i: number;
  j: number;
  savings: number;
  pointI: DeliveryPoint;
  pointJ: DeliveryPoint;
}

/**
 * Clarke-Wright: Расчет матрицы экономии
 */
function calculateSavingsMatrix(
  deliveryPoints: DeliveryPoint[],
  depot: DeliveryPoint,
  matrix: DistanceMatrix,
  _settings: OptimizationSettings
): SavingsPair[] {
  const savings: SavingsPair[] = [];
  const α = 0.5; // вес расстояния
  const β = 0.3; // вес времени
  const γ = 0.2; // вес совместимости временных окон

  // Максимальная разница временных окон для нормализации
  let maxTimeWindowDiff = 0;
  for (let i = 0; i < deliveryPoints.length; i++) {
    for (let j = i + 1; j < deliveryPoints.length; j++) {
      const ei = timeToMinutes(deliveryPoints[i].timeWindow.end);
      const ej = timeToMinutes(deliveryPoints[j].timeWindow.end);
      maxTimeWindowDiff = Math.max(maxTimeWindowDiff, Math.abs(ei - ej));
    }
  }
  maxTimeWindowDiff = Math.max(maxTimeWindowDiff, 1); // Избегаем деления на 0

  for (let i = 0; i < deliveryPoints.length; i++) {
    for (let j = i + 1; j < deliveryPoints.length; j++) {
      const pi = deliveryPoints[i];
      const pj = deliveryPoints[j];

      // Классическая экономия по расстоянию
      const d0i = getDistance(depot, pi, matrix);
      const dj0 = getDistance(pj, depot, matrix);
      const dij = getDistance(pi, pj, matrix);
      const savingsDistance = d0i + dj0 - dij;

      // Экономия по времени
      const time0i = getTravelTime(depot, pi, 0, matrix);
      const timej0 = getTravelTime(pj, depot, 0, matrix);
      const timeij = getTravelTime(pi, pj, time0i, matrix);
      const savingsTime = time0i + timej0 - timeij;

      // Совместимость временных окон
      const ei = timeToMinutes(pi.timeWindow.end);
      const ej = timeToMinutes(pj.timeWindow.end);
      const compatibilityScore = 1 - Math.abs(ei - ej) / maxTimeWindowDiff;

      // Взвешенная экономия
      const totalSavings = α * savingsDistance + β * savingsTime + γ * compatibilityScore;

      savings.push({
        i,
        j,
        savings: totalSavings,
        pointI: pi,
        pointJ: pj
      });
    }
  }

  // Сортировка по убыванию экономии
  savings.sort((a, b) => b.savings - a.savings);
  return savings;
}


/**
 * Clarke-Wright: Инициализация с комбинаторным распределением
 * Создает начальные маршруты с балансировкой нагрузки между водителями
 */
function initializeClarkeWrightRoutes(
  deliveryPoints: DeliveryPoint[],
  depot: DeliveryPoint,
  vehicles: Vehicle[],
  matrix: DistanceMatrix,
  settings: OptimizationSettings
): RouteState[] {
  const routes: RouteState[] = [];
  const startTime = timeToMinutes('06:00');
  
  // Используем комбинаторное распределение для балансировки
  const distribution = combinatorialDistribution(deliveryPoints, vehicles, depot);
  
  // Создаем маршруты на основе распределения
  for (const [vehicleId, points] of distribution.entries()) {
    if (points.length === 0) continue;
    
    const vehicle = vehicles.find(v => v.id === vehicleId);
    if (!vehicle) continue;
    
    // Сортируем точки по расстоянию от депо для оптимального порядка
    const sortedPoints = points.sort((a, b) => {
      const distA = getDistance(depot, a, matrix);
      const distB = getDistance(depot, b, matrix);
      return distA - distB;
    });
    
    // Создаем маршрут: депо -> точки -> депо
    const routePoints = [depot.id, ...sortedPoints.map(p => p.id), depot.id];
    
    // Проверяем ограничения
    if (!checkRouteConstraints(routePoints, vehicle, deliveryPoints, settings, matrix, depot)) {
      // Если не проходит, разбиваем на несколько маршрутов
      const maxPointsPerRoute = Math.ceil(sortedPoints.length / 2);
      
      for (let i = 0; i < sortedPoints.length; i += maxPointsPerRoute) {
        const routePointsSubset = sortedPoints.slice(i, i + maxPointsPerRoute);
        const subRoutePoints = [depot.id, ...routePointsSubset.map(p => p.id), depot.id];
        
        if (checkRouteConstraints(subRoutePoints, vehicle, deliveryPoints, settings, matrix, depot)) {
          // Создаем маршрут для подмножества
          let currentTime = startTime;
          const arrivalTimes: number[] = [currentTime];
          let totalDistance = 0;
          let totalLoad = 0;
          let totalVolume = 0;
          
          for (let j = 1; j < subRoutePoints.length - 1; j++) {
            const point = routePointsSubset[j - 1];
            const prevPoint = j === 1 ? depot : routePointsSubset[j - 2];
            
            const travelTime = getTravelTime(prevPoint, point, currentTime, matrix);
            const segmentDistance = getDistance(prevPoint, point, matrix);
            totalDistance += segmentDistance;
            currentTime += travelTime;
            
            const timeWindowStart = timeToMinutes(point.timeWindow.start);
            currentTime = Math.max(currentTime, timeWindowStart);
            currentTime += settings.loadingTime;
            
            arrivalTimes.push(currentTime);
            totalLoad += point.cargo.weight;
            totalVolume += point.cargo.volume;
          }
          
          totalDistance += getDistance(routePointsSubset[routePointsSubset.length - 1], depot, matrix);
          const returnTime = getTravelTime(routePointsSubset[routePointsSubset.length - 1], depot, currentTime, matrix);
          currentTime += returnTime;
          arrivalTimes.push(currentTime);
          
          routes.push({
            vehicleId: vehicle.id,
            points: subRoutePoints,
            currentLoad: totalLoad,
            currentVolume: totalVolume,
            arrivalTimes,
            totalDistance,
            totalTime: currentTime - startTime
          });
        } else {
          // Если даже подмножество не проходит, создаем отдельные маршруты
          for (const point of routePointsSubset) {
            const singleRoutePoints = [depot.id, point.id, depot.id];
            const timeToPoint = getTravelTime(depot, point, startTime, matrix);
            const timeFromPoint = getTravelTime(point, depot, startTime + timeToPoint, matrix);
            const arrivalTime = startTime + timeToPoint;
            const returnTime = Math.max(arrivalTime, timeToMinutes(point.timeWindow.start)) + settings.loadingTime + timeFromPoint;
            
            routes.push({
              vehicleId: vehicle.id,
              points: singleRoutePoints,
              currentLoad: point.cargo.weight,
              currentVolume: point.cargo.volume,
              arrivalTimes: [startTime, arrivalTime, returnTime],
              totalDistance: getDistance(depot, point, matrix) + getDistance(point, depot, matrix),
              totalTime: returnTime - startTime
            });
          }
        }
      }
      continue;
    }
    
    // Создаем маршрут для всех точек
    let currentTime = startTime;
    const arrivalTimes: number[] = [currentTime];
    let totalDistance = 0;
    let totalLoad = 0;
    let totalVolume = 0;
    
    for (let j = 1; j < routePoints.length - 1; j++) {
      const point = sortedPoints[j - 1];
      const prevPoint = j === 1 ? depot : sortedPoints[j - 2];
      
      const travelTime = getTravelTime(prevPoint, point, currentTime, matrix);
      const segmentDistance = getDistance(prevPoint, point, matrix);
      totalDistance += segmentDistance;
      currentTime += travelTime;
      
      const timeWindowStart = timeToMinutes(point.timeWindow.start);
      currentTime = Math.max(currentTime, timeWindowStart);
      currentTime += settings.loadingTime;
      
      arrivalTimes.push(currentTime);
      totalLoad += point.cargo.weight;
      totalVolume += point.cargo.volume;
    }
    
    // Добавляем расстояние обратно к депо
    const lastPoint = sortedPoints[sortedPoints.length - 1];
    totalDistance += getDistance(lastPoint, depot, matrix);
    const returnTime = getTravelTime(lastPoint, depot, currentTime, matrix);
    currentTime += returnTime;
    arrivalTimes.push(currentTime);
    
    routes.push({
      vehicleId: vehicle.id,
      points: routePoints,
      currentLoad: totalLoad,
      currentVolume: totalVolume,
      arrivalTimes,
      totalDistance,
      totalTime: currentTime - startTime
    });
  }
  
  // Проверяем, что все точки покрыты
  const coveredPointIds = new Set<string>();
  routes.forEach(route => {
    route.points.forEach(pointId => {
      if (pointId !== depot.id) coveredPointIds.add(pointId);
    });
  });
  
  // Добавляем непокрытые точки (fallback)
  const uncoveredPoints = deliveryPoints.filter(p => !coveredPointIds.has(p.id));
  if (uncoveredPoints.length > 0) {
    console.warn(`Найдено ${uncoveredPoints.length} непокрытых точек после комбинаторного распределения, добавляем`);
    let vehicleIndex = 0;
    
    for (const point of uncoveredPoints) {
      const vehicle = vehicles[vehicleIndex % vehicles.length];
      vehicleIndex++;
      
      const timeToPoint = getTravelTime(depot, point, startTime, matrix);
      const timeFromPoint = getTravelTime(point, depot, startTime + timeToPoint, matrix);
      const arrivalTime = startTime + timeToPoint;
      const returnTime = Math.max(arrivalTime, timeToMinutes(point.timeWindow.start)) + settings.loadingTime + timeFromPoint;
      
      routes.push({
        vehicleId: vehicle.id,
        points: [depot.id, point.id, depot.id],
        currentLoad: point.cargo.weight,
        currentVolume: point.cargo.volume,
        arrivalTimes: [startTime, arrivalTime, returnTime],
        totalDistance: getDistance(depot, point, matrix) + getDistance(point, depot, matrix),
        totalTime: returnTime - startTime
      });
    }
  }
  
  return routes;
}

/**
 * Проверка ограничений маршрута
 */
/**
 * Вычисление расстояния от депо до самой дальней точки маршрута
 */
function getMaxDistanceFromDepot(
  routePoints: string[],
  points: DeliveryPoint[],
  matrix: DistanceMatrix,
  depot: DeliveryPoint
): number {
  let maxDistance = 0;
  for (const routePointId of routePoints) {
    if (routePointId === depot.id) continue;
    const point = points.find(p => p.id === routePointId);
    if (point) {
      const distance = getDistance(depot, point, matrix);
      maxDistance = Math.max(maxDistance, distance);
    }
  }
  return maxDistance;
}

function checkRouteConstraints(
  routePoints: string[],
  vehicle: Vehicle,
  points: DeliveryPoint[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint
): boolean {
  let currentLoad = 0;
  let currentVolume = 0;
  let currentTime = timeToMinutes('06:00');
  let totalDistance = 0;

  // Проверка максимального расстояния маршрута
  const maxRouteLength = settings.maxRouteLength || 200; // по умолчанию 200 км
  // Убрали жесткое ограничение 50 км - используем только как штраф, не как блокировку
  // Это гарантирует, что все точки попадут в маршруты

  for (let i = 1; i < routePoints.length - 1; i++) {
    const pointId = routePoints[i];
    const point = points.find(p => p.id === pointId);
    if (!point) return false;

    // Убрали жесткую проверку расстояния от депо
    // Теперь это только штраф в целевой функции, а не блокировка

    // Проверка емкости
    currentLoad += point.cargo.weight;
    currentVolume += point.cargo.volume;
    
    if (currentLoad > vehicle.capacity || currentVolume > vehicle.volume) {
      return false;
    }

    // Проверка временных окон
    const prevPoint = i === 1 ? depot : points.find(p => p.id === routePoints[i - 1]) || depot;
    const travelTime = getTravelTime(prevPoint, point, currentTime, matrix);
    const segmentDistance = getDistance(prevPoint, point, matrix);
    totalDistance += segmentDistance;
    
    currentTime += travelTime;

    const timeWindowStart = timeToMinutes(point.timeWindow.start);
    const timeWindowEnd = timeToMinutes(point.timeWindow.end);

    if (currentTime > timeWindowEnd) {
      if (settings.strictTimeWindows) return false;
      // При нестрогих окнах допускаем опоздание до 1 часа
      if (currentTime > timeWindowEnd + 60) return false;
    }

    const serviceTime = settings.loadingTime;
    currentTime = Math.max(currentTime, timeWindowStart) + serviceTime;
  }

  // Проверка общего расстояния маршрута (ослаблена - только очень длинные маршруты)
  // Увеличиваем лимит в 2 раза для гарантии покрытия всех точек
  if (totalDistance > maxRouteLength * 2) {
    return false; // Маршрут слишком длинный (только экстремальные случаи)
  }

  // Убрали проверку максимального расстояния от депо - это теперь только штраф
  // Гарантируем, что все точки попадут в маршруты

  return true;
}

/**
 * Clarke-Wright: Объединение маршрутов
 */
function mergeClarkeWrightRoutes(
  routeI: RouteState,
  routeJ: RouteState,
  pointI: DeliveryPoint,
  pointJ: DeliveryPoint,
  vehicle: Vehicle,
  points: DeliveryPoint[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint
): RouteState | null {
  // Проверяем, что i - последняя точка перед депо в Ri, j - первая после депо в Rj
  const iIndex = routeI.points.indexOf(pointI.id);
  const jIndex = routeJ.points.indexOf(pointJ.id);

  if (iIndex === -1 || jIndex === -1) return null;
  
  // i должна быть предпоследней (последняя - депо)
  if (iIndex !== routeI.points.length - 2) return null;
  // j должна быть второй (первая - депо)
  if (jIndex !== 1) return null;

  // Создаем объединенный маршрут: Ri без последнего депо + Rj без первого депо
  const combinedPoints = [
    ...routeI.points.slice(0, -1),
    ...routeJ.points.slice(1)
  ];

  // Проверяем ограничения
  if (!checkRouteConstraints(combinedPoints, vehicle, points, settings, matrix, depot)) {
    return null;
  }

  // Создаем новый маршрут
  const newRoute: RouteState = {
    vehicleId: vehicle.id,
    points: combinedPoints,
    currentLoad: routeI.currentLoad + routeJ.currentLoad,
    currentVolume: routeI.currentVolume + routeJ.currentVolume,
    arrivalTimes: [],
    totalDistance: 0,
    totalTime: 0
  };

  // Пересчитываем времена прибытия
  let currentTime = timeToMinutes('06:00');
  newRoute.arrivalTimes = [currentTime];

  for (let i = 1; i < newRoute.points.length; i++) {
    const prevPoint = newRoute.points[i - 1] === depot.id 
      ? depot 
      : points.find(p => p.id === newRoute.points[i - 1]) || depot;
    const point = newRoute.points[i] === depot.id
      ? depot
      : points.find(p => p.id === newRoute.points[i]) || depot;

    const travelTime = getTravelTime(prevPoint, point, currentTime, matrix);
    currentTime += travelTime;

    if (point.type !== 'depot') {
      const timeWindowStart = timeToMinutes(point.timeWindow.start);
      currentTime = Math.max(currentTime, timeWindowStart);
      const serviceTime = settings.loadingTime;
      currentTime += serviceTime;
    }

    newRoute.arrivalTimes.push(currentTime);
  }

  newRoute.totalTime = currentTime - newRoute.arrivalTimes[0];
  
  // Расчет общего расстояния
  for (let i = 0; i < newRoute.points.length - 1; i++) {
    const from = newRoute.points[i] === depot.id ? depot : points.find(p => p.id === newRoute.points[i]) || depot;
    const to = newRoute.points[i + 1] === depot.id ? depot : points.find(p => p.id === newRoute.points[i + 1]) || depot;
    newRoute.totalDistance += getDistance(from, to, matrix);
  }

  return newRoute;
}

/**
 * Clarke-Wright Savings Algorithm (основная функция)
 * Улучшенная версия с географическими ограничениями
 */
function clarkeWrightSavings(
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix
): RouteState[] {
  const depot = getDepot(points);
  if (!depot) throw new Error('Не найдена база (depot)');

  const deliveryPoints = points.filter(p => p.type !== 'depot');
  if (deliveryPoints.length === 0) return [];

  const activeVehicles = vehicles.filter(v => v.isActive);
  if (activeVehicles.length === 0) throw new Error('Нет активных транспортных средств');

  // Шаг 1: Инициализация с комбинаторным распределением
  let routes = initializeClarkeWrightRoutes(deliveryPoints, depot, activeVehicles, matrix, settings);
  
  // Логируем распределение для отладки
  const routeStats = routes.map(route => ({
    vehicleId: route.vehicleId,
    points: route.points.length - 2, // без депо
    distance: route.totalDistance,
    time: route.totalTime,
    load: route.currentLoad,
  }));
  
  console.log('Распределение после комбинаторной инициализации:');
  routeStats.forEach(stat => {
    console.log(`  Водитель ${stat.vehicleId}: ${stat.points} точек, ${stat.distance.toFixed(1)} км, ${stat.time} мин, ${stat.load} кг`);
  });
  
  // Проверяем, что все точки покрыты
  const coveredPointIds = new Set<string>();
  routes.forEach(route => {
    route.points.forEach(pointId => {
      if (pointId !== depot.id) coveredPointIds.add(pointId);
    });
  });
  
  // Добавляем точки, которые не попали в маршруты (fallback)
  const uncoveredPoints = deliveryPoints.filter(p => !coveredPointIds.has(p.id));
  if (uncoveredPoints.length > 0) {
    console.warn(`Найдено ${uncoveredPoints.length} непокрытых точек, добавляем в отдельные маршруты`);
    let vehicleIndex = 0;
    const startTime = timeToMinutes('06:00');
    
    // Распределяем непокрытые точки равномерно
    for (const point of uncoveredPoints) {
      const vehicle = activeVehicles[vehicleIndex % activeVehicles.length];
      vehicleIndex++;
      
      const timeToPoint = getTravelTime(depot, point, startTime, matrix);
      const timeFromPoint = getTravelTime(point, depot, startTime + timeToPoint, matrix);
      const arrivalTime = startTime + timeToPoint;
      const returnTime = Math.max(arrivalTime, timeToMinutes(point.timeWindow.start)) + settings.loadingTime + timeFromPoint;
      
      routes.push({
        vehicleId: vehicle.id,
        points: [depot.id, point.id, depot.id],
        currentLoad: point.cargo.weight,
        currentVolume: point.cargo.volume,
        arrivalTimes: [startTime, arrivalTime, returnTime],
        totalDistance: getDistance(depot, point, matrix) + getDistance(point, depot, matrix),
        totalTime: returnTime - startTime
      });
    }
  }

  // Шаг 2: Расчет матрицы экономии (только для близких точек)
  const savingsPairs = calculateSavingsMatrix(deliveryPoints, depot, matrix, settings);
  
  // Фильтруем пары - объединяем только близкие точки (в пределах 40 км друг от друга, ослаблено)
  const filteredSavings = savingsPairs.filter(pair => {
    const distance = getDistance(pair.pointI, pair.pointJ, matrix);
    return distance <= 40; // Увеличено с 30 до 40 для лучшего покрытия
  });

  // Шаг 3: Объединение маршрутов с дополнительными проверками
  for (const pair of filteredSavings) {
    const pointI = pair.pointI;
    const pointJ = pair.pointJ;

    // Проверяем, что точки географически близки (ослаблено)
    const distanceBetween = getDistance(pointI, pointJ, matrix);
    if (distanceBetween > 40) continue; // Увеличено с 30 до 40

    // Находим маршруты, содержащие i и j
    const routeI = routes.find(r => r.points.includes(pointI.id) && !r.points.includes(pointJ.id));
    const routeJ = routes.find(r => r.points.includes(pointJ.id) && !r.points.includes(pointI.id));

    if (!routeI || !routeJ) continue;
    
    // Убрали проверку расстояния от депо - теперь это только штраф, не блокировка
    // Это позволяет объединять больше маршрутов

    // Проверяем, можно ли объединить
    const vehicle = activeVehicles.find(v => v.id === routeI.vehicleId) || activeVehicles[0];
    const mergedRoute = mergeClarkeWrightRoutes(routeI, routeJ, pointI, pointJ, vehicle, points, settings, matrix, depot);

    if (mergedRoute) {
      // Дополнительная проверка: объединенный маршрут не должен быть экстремально длинным
      // Ослаблено - только очень длинные маршруты (в 2 раза больше лимита)
      if (mergedRoute.totalDistance > (settings.maxRouteLength || 200) * 2) {
        continue; // Пропускаем только экстремально длинные маршруты
      }
      
      // Удаляем старые маршруты и добавляем объединенный
      routes = routes.filter(r => r !== routeI && r !== routeJ);
      routes.push(mergedRoute);
    }
  }

  return routes;
}

/**
 * ============================================
 * Large Neighborhood Search (LNS)
 * ============================================
 */

/**
 * Расчет стоимости решения (сумма расстояний и времени)
 */
/**
 * Улучшенная целевая функция с учетом всех факторов
 * F(solution) = w₁·total_distance + w₂·total_time + w₃·imbalance + w₄·penalty
 * 
 * Использует адаптивные веса через метод Чернова и кэширование для ускорения
 */
function calculateSolutionCost(
  routeStates: RouteState[],
  settings: OptimizationSettings,
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  useAdaptiveWeights: boolean = true,
  useCache: boolean = true,
  matrix?: DistanceMatrix,
  depot?: DeliveryPoint
): number {
  if (routeStates.length === 0) return Infinity;
  
  // Создаем ключ для кэша (упрощенный, но быстрый)
  if (useCache) {
    const cacheKey = routeStates
      .map(r => `${r.vehicleId}:${r.points.join(',')}:${r.totalDistance.toFixed(1)}:${r.totalTime}`)
      .join('|') + `:${JSON.stringify(settings)}`;
    
    if (costCache.has(cacheKey)) {
      return costCache.get(cacheKey)!;
    }
  }
  
  // Базовые веса
  const baseW1 = settings.minimizeDistance ? 0.3 : 0.0;
  const baseW2 = settings.minimizeTime ? 0.3 : 0.0;
  const baseW3 = settings.balanceLoad ? 0.2 : 0.0;
  const baseW4 = 0.2; // всегда учитываем штрафы
  
  // Вычисляем адаптивные веса через метод Чернова
  let w1 = baseW1;
  let w2 = baseW2;
  let w3 = baseW3;
  let w4 = baseW4;
  
  if (useAdaptiveWeights) {
    // Создаем контекст оптимизации
    let totalDistance = 0;
    let totalTime = 0;
    let totalLoad = 0;
    let avgPriority = 0;
    
    for (const route of routeStates) {
      totalDistance += route.totalDistance;
      totalTime += route.totalTime;
      totalLoad += route.currentLoad;
    }
    
    const priorityValues = routeStates.flatMap(route => 
      route.points
        .map(id => points.find(p => p.id === id))
        .filter(p => p && p.type !== 'depot')
        .map(p => {
          if (p!.priority === 'high') return 3;
          if (p!.priority === 'medium') return 2;
          return 1;
        })
    );
    avgPriority = priorityValues.length > 0
      ? priorityValues.reduce((a, b) => a + b, 0) / priorityValues.length
      : 1;
    
    const context: OptimizationContext = {
      currentHour: new Date().getHours(),
      currentDay: new Date().getDay(),
      totalLoad,
      routeCount: routeStates.length,
      avgPriority,
      totalDistance,
      totalTime,
    };
    
    // Вычисляем адаптивные веса через метод Чернова
    const adaptiveWeights = computeAdaptiveWeights(context, {
      w1: baseW1,
      w2: baseW2,
      w3: baseW3,
      w4: baseW4,
    });
    
    w1 = adaptiveWeights.w1;
    w2 = adaptiveWeights.w2;
    w3 = adaptiveWeights.w3;
    w4 = adaptiveWeights.w4;
  }
  
  let totalDistance = 0;
  let totalTime = 0;
  
  // Рассчитываем total_distance и total_time
  for (const route of routeStates) {
    totalDistance += route.totalDistance;
    totalTime += route.totalTime; // в минутах
  }
  
  // Рассчитываем imbalance (дисбаланс загрузки) - оптимизированная версия
  let imbalance = 0;
  if (settings.balanceLoad && routeStates.length > 1) {
    // Используем более эффективный расчет через одно прохождение
    let sumLoad = 0;
    let sumTime = 0;
    let sumPoints = 0;
    const routeCount = routeStates.length;
    
    for (const route of routeStates) {
      sumLoad += route.currentLoad;
      sumTime += route.totalTime;
      sumPoints += route.points.length - 2; // без депо
    }
    
    const avgLoad = sumLoad / routeCount;
    const avgTime = sumTime / routeCount;
    const avgPoints = sumPoints / routeCount;
    
    // Вычисляем дисперсию за один проход (более эффективно)
    let loadVariance = 0;
    let timeVariance = 0;
    let pointsVariance = 0;
    
    for (const route of routeStates) {
      const loadDiff = route.currentLoad - avgLoad;
      const timeDiff = route.totalTime - avgTime;
      const pointsDiff = (route.points.length - 2) - avgPoints;
      
      loadVariance += loadDiff * loadDiff;
      timeVariance += timeDiff * timeDiff;
      pointsVariance += pointsDiff * pointsDiff;
    }
    
    // Нормализуем (приводим к масштабу расстояний/времени)
    // Используем стандартное отклонение вместо дисперсии для лучшей масштабируемости
    imbalance = (
      Math.sqrt(loadVariance / routeCount) / 1000 +  // стандартное отклонение загрузки
      Math.sqrt(timeVariance / routeCount) / 60 +     // стандартное отклонение времени
      Math.sqrt(pointsVariance / routeCount) * 0.1    // стандартное отклонение точек
    );
  }
  
  // Рассчитываем penalty (штрафы за нарушения)
  let penalty = 0;
  
  for (let i = 0; i < routeStates.length; i++) {
    const route = routeStates[i];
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
        penalty += violation * 100; // 100 единиц за каждую минуту опоздания
      }
      
      // Штраф за слишком раннее прибытие (если больше maxIdleTime)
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
      penalty += overload * 1000; // большой штраф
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
    
    // Штраф за слишком длинный маршрут (географический разброс)
    const maxRouteLength = settings.maxRouteLength || 200;
    if (route.totalDistance > maxRouteLength) {
      const excessDistance = route.totalDistance - maxRouteLength;
      penalty += excessDistance * 2000; // Очень большой штраф
    }
    
    // Штраф за слишком большое расстояние от депо (если matrix и depot доступны)
    // Ослаблено - штраф начинается с 80 км вместо 50, чтобы не блокировать нормальные маршруты
    if (matrix && depot) {
      const maxDistanceFromDepot = getMaxDistanceFromDepot(route.points, points, matrix, depot);
      if (maxDistanceFromDepot > 80) {
        const excessDistance = maxDistanceFromDepot - 80;
        penalty += excessDistance * 2000; // Штраф за точки далеко от депо (ослаблен)
      } else if (maxDistanceFromDepot > 50) {
        // Мягкий штраф за точки дальше 50 км, но не блокируем
        const excessDistance = maxDistanceFromDepot - 50;
        penalty += excessDistance * 500; // Меньший штраф
      }
    }
    
    // Штраф за слишком много точек в одном маршруте (географический разброс)
    const pointCount = route.points.length - 2; // без депо
    const maxPointsPerRoute = Math.ceil(points.filter(p => p.type !== 'depot').length / vehicles.length * 1.5);
    if (pointCount > maxPointsPerRoute) {
      const excessPoints = pointCount - maxPointsPerRoute;
      penalty += excessPoints * 500; // Штраф за перегруженный маршрут
    }
  }
  
  // Итоговая стоимость
  const cost = w1 * totalDistance + 
               w2 * (totalTime / 60) + // конвертируем минуты в часы
               w3 * imbalance +
               w4 * (penalty / 1000); // нормализуем штрафы
  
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

/**
 * LNS: Random Removal - удаление случайных точек
 */
function randomRemoval(
  solution: RouteState[],
  q: number,
  points: DeliveryPoint[]
): { removedPoints: DeliveryPoint[]; newSolution: RouteState[] } {
  const allPointIds = new Set<string>();
  solution.forEach(route => {
    route.points.forEach(pointId => {
      const point = points.find(p => p.id === pointId);
      if (point && point.type !== 'depot') {
        allPointIds.add(pointId);
      }
    });
  });
  
  const pointIdsArray = Array.from(allPointIds);
  const shuffled = pointIdsArray.sort(() => Math.random() - 0.5);
  const removedIds = shuffled.slice(0, Math.min(q, shuffled.length));
  
  const removedPoints = removedIds.map(id => points.find(p => p.id === id)!).filter(Boolean);
  
  // Создаем новое решение без удаленных точек
  const newSolution: RouteState[] = [];
  for (const route of solution) {
    const newPoints = route.points.filter(id => !removedIds.includes(id));
    if (newPoints.length > 1) { // Оставляем только маршруты с депо
      let newLoad = 0;
      let newVolume = 0;
      
      newPoints.forEach(pointId => {
        const point = points.find(p => p.id === pointId);
        if (point && point.type !== 'depot') {
          newLoad += point.cargo.weight;
          newVolume += point.cargo.volume;
        }
      });
      
      newSolution.push({
        ...route,
        points: newPoints,
        currentLoad: newLoad,
        currentVolume: newVolume
      });
    }
  }
  
  return { removedPoints, newSolution };
}

/**
 * LNS: Worst Removal - удаление "дорогих" точек
 */
function worstRemoval(
  solution: RouteState[],
  q: number,
  points: DeliveryPoint[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint,
  vehicles: Vehicle[]
): { removedPoints: DeliveryPoint[]; newSolution: RouteState[] } {
  const pointCosts: Array<{ point: DeliveryPoint; cost: number }> = [];
  
  // Для каждой точки рассчитываем стоимость (насколько дорого ее удаление)
  const allPointIds = new Set<string>();
  solution.forEach(route => {
    route.points.forEach(pointId => {
      const point = points.find(p => p.id === pointId);
      if (point && point.type !== 'depot') {
        allPointIds.add(pointId);
      }
    });
  });
  
  for (const pointId of allPointIds) {
    const point = points.find(p => p.id === pointId);
    if (!point || point.type === 'depot') continue;
    
    // Создаем решение без этой точки
    const solutionWithoutPoint: RouteState[] = [];
    for (const route of solution) {
      const newPoints = route.points.filter(id => id !== pointId);
      if (newPoints.length > 1) {
        let newLoad = 0;
        let newVolume = 0;
        
        newPoints.forEach(id => {
          const p = points.find(pp => pp.id === id);
          if (p && p.type !== 'depot') {
            newLoad += p.cargo.weight;
            newVolume += p.cargo.volume;
          }
        });
        
        solutionWithoutPoint.push({
          ...route,
          points: newPoints,
          currentLoad: newLoad,
          currentVolume: newVolume
        });
      }
    }
    
    const costWith = calculateSolutionCost(solution, settings, points, vehicles, true, true, matrix, depot);
    const costWithout = calculateSolutionCost(solutionWithoutPoint, settings, points, vehicles, true, true, matrix, depot);
    const pointCost = costWith - costWithout; // Насколько дорого удаление
    
    pointCosts.push({ point, cost: pointCost });
  }
  
  // Сортируем по убыванию стоимости
  pointCosts.sort((a, b) => b.cost - a.cost);
  
  // Выбираем q самых дорогих точек
  const removedPoints = pointCosts.slice(0, Math.min(q, pointCosts.length)).map(item => item.point);
  const removedIds = new Set(removedPoints.map(p => p.id));
  
  // Создаем новое решение без удаленных точек
  const newSolution: RouteState[] = [];
  for (const route of solution) {
    const newPoints = route.points.filter(id => !removedIds.has(id));
    if (newPoints.length > 1) {
      let newLoad = 0;
      let newVolume = 0;
      
      newPoints.forEach(pointId => {
        const point = points.find(p => p.id === pointId);
        if (point && point.type !== 'depot') {
          newLoad += point.cargo.weight;
          newVolume += point.cargo.volume;
        }
      });
      
      newSolution.push({
        ...route,
        points: newPoints,
        currentLoad: newLoad,
        currentVolume: newVolume
      });
    }
  }
  
  return { removedPoints, newSolution };
}

/**
 * LNS: Shaw Removal - удаление похожих точек
 */
function shawRemoval(
  solution: RouteState[],
  q: number,
  points: DeliveryPoint[],
  matrix: DistanceMatrix
): { removedPoints: DeliveryPoint[]; newSolution: RouteState[] } {
  // Выбираем случайную точку-семя
  const allPointIds = Array.from(new Set(
    solution.flatMap(route => route.points.filter(id => {
      const point = points.find(p => p.id === id);
      return point && point.type !== 'depot';
    }))
  ));
  
  if (allPointIds.length === 0) {
    return { removedPoints: [], newSolution: solution };
  }
  
  const seedId = allPointIds[Math.floor(Math.random() * allPointIds.length)];
  const seedPoint = points.find(p => p.id === seedId);
  if (!seedPoint) {
    return { removedPoints: [], newSolution: solution };
  }
  
  // Находим максимальные значения для нормализации
  let maxDistance = 0;
  let maxTimeDiff = 0;
  let maxServiceTime = 0;
  
  for (const point of points) {
    if (point.type === 'depot') continue;
    const dist = getDistance(seedPoint, point, matrix);
    maxDistance = Math.max(maxDistance, dist);
    
    const timeDiff = Math.abs(
      timeToMinutes(point.timeWindow.end) - timeToMinutes(seedPoint.timeWindow.end)
    );
    maxTimeDiff = Math.max(maxTimeDiff, timeDiff);
    
    maxServiceTime = Math.max(maxServiceTime, 30); // Примерное время обслуживания
  }
  
  maxDistance = Math.max(maxDistance, 1);
  maxTimeDiff = Math.max(maxTimeDiff, 1);
  maxServiceTime = Math.max(maxServiceTime, 1);
  
  // Рассчитываем схожесть для каждой точки
  const similarities: Array<{ point: DeliveryPoint; similarity: number }> = [];
  const α = 0.4; // вес расстояния
  const β = 0.3; // вес временного окна
  const γ = 0.3; // вес времени обслуживания
  
  for (const pointId of allPointIds) {
    const point = points.find(p => p.id === pointId);
    if (!point || point.type === 'depot') continue;
    
    const distance = getDistance(seedPoint, point, matrix);
    const timeDiff = Math.abs(
      timeToMinutes(point.timeWindow.end) - timeToMinutes(seedPoint.timeWindow.end)
    );
    const serviceTimeDiff = 0; // Упрощение - считаем одинаковым
    
    const similarity = 
      α * (distance / maxDistance) +
      β * (timeDiff / maxTimeDiff) +
      γ * (serviceTimeDiff / maxServiceTime);
    
    similarities.push({ point, similarity });
  }
  
  // Сортируем по убыванию схожести (более похожие первыми)
  similarities.sort((a, b) => a.similarity - b.similarity);
  
  // Выбираем q самых похожих точек
  const removedPoints = similarities.slice(0, Math.min(q, similarities.length)).map(item => item.point);
  const removedIds = new Set(removedPoints.map(p => p.id));
  
  // Создаем новое решение без удаленных точек
  const newSolution: RouteState[] = [];
  for (const route of solution) {
    const newPoints = route.points.filter(id => !removedIds.has(id));
    if (newPoints.length > 1) {
      let newLoad = 0;
      let newVolume = 0;
      
      newPoints.forEach(pointId => {
        const point = points.find(p => p.id === pointId);
        if (point && point.type !== 'depot') {
          newLoad += point.cargo.weight;
          newVolume += point.cargo.volume;
        }
      });
      
      newSolution.push({
        ...route,
        points: newPoints,
        currentLoad: newLoad,
        currentVolume: newVolume
      });
    }
  }
  
  return { removedPoints, newSolution };
}

/**
 * LNS: Regret-k Insertion для восстановления маршрутов
 */
function regretKInsertion(
  solution: RouteState[],
  removedPoints: DeliveryPoint[],
  k: number,
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix
): RouteState[] {
  const activeVehicles = vehicles.filter(v => v.isActive);
  const newSolution = solution.map(route => ({ ...route }));
  const unassignedPoints = [...removedPoints];
  
  while (unassignedPoints.length > 0) {
    const regretValues: Array<{
      point: DeliveryPoint;
      regret: number;
      bestInsertion: InsertionCost;
      bestVehicleIndex: number;
    }> = [];
    
    // Для каждой нераспределенной точки рассчитываем regret
    for (const point of unassignedPoints) {
      const insertionCosts: Array<{ cost: number; insertion: InsertionCost; vehicleIndex: number }> = [];
      
      // Находим все возможные вставки
      for (let vIdx = 0; vIdx < newSolution.length; vIdx++) {
        const routeState = newSolution[vIdx];
        const vehicle = activeVehicles.find(v => v.id === routeState.vehicleId) || activeVehicles[0];
        
        for (let pos = 0; pos < routeState.points.length; pos++) {
          const insertion = calculateInsertionCost(
            routeState,
            pos,
            point,
            vehicle,
            points,
            settings,
            matrix
          );
          
          if (insertion) {
            insertionCosts.push({
              cost: insertion.cost,
              insertion,
              vehicleIndex: vIdx
            });
          }
        }
      }
      
      if (insertionCosts.length === 0) continue; // Нет допустимых вставок
      
      // Сортируем по стоимости
      insertionCosts.sort((a, b) => a.cost - b.cost);
      
      if (insertionCosts.length === 1) {
        // Только один вариант - высокий regret
        regretValues.push({
          point,
          regret: Infinity,
          bestInsertion: insertionCosts[0].insertion,
          bestVehicleIndex: insertionCosts[0].vehicleIndex
        });
      } else {
        // Рассчитываем regret
        const bestCost = insertionCosts[0].cost;
        const kBestCosts = insertionCosts.slice(0, Math.min(k, insertionCosts.length));
        const sumOtherCosts = kBestCosts.slice(1).reduce((sum, item) => sum + item.cost, 0);
        const regret = sumOtherCosts - (kBestCosts.length - 1) * bestCost;
        
        regretValues.push({
          point,
          regret,
          bestInsertion: insertionCosts[0].insertion,
          bestVehicleIndex: insertionCosts[0].vehicleIndex
        });
      }
    }
    
    if (regretValues.length === 0) break; // Нет точек для вставки
    
    // Выбираем точку с максимальным regret
    regretValues.sort((a, b) => b.regret - a.regret);
    const selected = regretValues[0];
    
    // Вставляем выбранную точку
    const routeState = newSolution[selected.bestVehicleIndex];
    const point = selected.point;
    
    routeState.points.splice(selected.bestInsertion.position + 1, 0, point.id);
    routeState.currentLoad += point.cargo.weight;
    routeState.currentVolume += point.cargo.volume;
    
    const timeWindowStart = timeToMinutes(point.timeWindow.start);
    const actualArrivalTime = Math.max(selected.bestInsertion.arrivalTime, timeWindowStart);
    
    const vehicle = activeVehicles.find(v => v.id === routeState.vehicleId) || activeVehicles[0];
    const depot = getDepot(points);
    if (!depot) throw new Error('Не найдена база (depot)');
    
    routeState.arrivalTimes = recalculateArrivalTimes(
      routeState.points,
      routeState.arrivalTimes,
      selected.bestInsertion.position,
      point,
      actualArrivalTime,
      points,
      vehicle,
      settings,
      matrix,
      depot
    );
    
    // Удаляем точку из списка нераспределенных
    const index = unassignedPoints.findIndex(p => p.id === point.id);
    if (index >= 0) {
      unassignedPoints.splice(index, 1);
    }
  }
  
  return newSolution;
}

/**
 * Adaptive Large Neighborhood Search - основной цикл с адаптацией весов операторов
 */
function largeNeighborhoodSearch(
  initialSolution: RouteState[],
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint,
  maxIterationsOverride?: number,
  progressCallback?: (progress: number) => void
): RouteState[] {
  let bestSolution = initialSolution.map(route => ({ ...route }));
  let currentSolution = initialSolution.map(route => ({ ...route }));
  
  // Адаптивное количество итераций в зависимости от размера задачи
  const deliveryPoints = points.filter(p => p.type !== 'depot');
  const pointCount = deliveryPoints.length;
  // Используем переданное значение или вычисляем адаптивно
  const maxIterations = maxIterationsOverride ?? Math.min(
    Math.max(200, Math.floor(pointCount * 15)), // минимум 200, максимум pointCount * 15
    800 // но не более 800 для скорости
  );
  const initialTemperature = 1000;
  const qMin = Math.max(1, Math.floor(0.1 * deliveryPoints.length));
  const qMax = Math.max(qMin, Math.floor(0.4 * deliveryPoints.length));
  
  // Раннее прерывание: если нет улучшений N итераций подряд
  let noImprovementCount = 0;
  const maxNoImprovement = Math.max(50, Math.floor(maxIterations / 10)); // 10% от maxIterations
  let bestCost = calculateSolutionCost(bestSolution, settings, points, vehicles, true, true, matrix, depot);
  
  // Adaptive LNS: веса для операторов разрушения
  let weights = {
    random: 1.0,
    worst: 1.0,
    shaw: 1.0
  };
  
  // Статистика использования операторов
  const usage = { random: 0, worst: 0, shaw: 0 };
  const scores = { random: 0, worst: 0, shaw: 0 };
  const σ1 = 1.0; // очки за ухудшение
  const σ2 = 2.0; // очки за равное качество
  const σ3 = 3.0; // очки за улучшение
  const updateFrequency = 100; // обновление весов каждые 100 итераций
  const λ = 0.8; // коэффициент затухания
  
  console.log(`Adaptive LNS: Начало улучшения решения (${maxIterations} итераций, ${pointCount} точек)`);
  
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    // Обновляем прогресс
    if (progressCallback && iteration % 10 === 0) {
      const progress = ((iteration + 1) / maxIterations) * 100;
      progressCallback(progress);
    }
    
    // Раннее прерывание при отсутствии улучшений
    if (noImprovementCount >= maxNoImprovement) {
      console.log(`Adaptive LNS: Раннее прерывание на итерации ${iteration + 1} (нет улучшений ${noImprovementCount} итераций)`);
      break;
    }
    // Шаг 1: Разрушение (выбрать одну из стратегий на основе весов)
    const q = Math.floor(qMin + Math.random() * (qMax - qMin));
    
    // Вычисляем вероятности на основе весов
    const totalWeight = weights.random + weights.worst + weights.shaw;
    const probRandom = weights.random / totalWeight;
    const probWorst = weights.worst / totalWeight;
    
    const rand = Math.random();
    
    let removedPoints: DeliveryPoint[];
    let destroyedSolution: RouteState[];
    let operatorUsed: 'random' | 'worst' | 'shaw';
    
    if (rand < probRandom) {
      // Random Removal
      operatorUsed = 'random';
      const result = randomRemoval(currentSolution, q, points);
      removedPoints = result.removedPoints;
      destroyedSolution = result.newSolution;
    } else if (rand < probRandom + probWorst) {
      // Worst Removal
      operatorUsed = 'worst';
      const result = worstRemoval(currentSolution, q, points, settings, matrix, depot, vehicles);
      removedPoints = result.removedPoints;
      destroyedSolution = result.newSolution;
    } else {
      // Shaw Removal
      operatorUsed = 'shaw';
      const result = shawRemoval(currentSolution, q, points, matrix);
      removedPoints = result.removedPoints;
      destroyedSolution = result.newSolution;
    }
    
    usage[operatorUsed]++;
    
    // Шаг 2: Восстановление (regret-k insertion) с предварительной фильтрацией через Чернова
    // Используем черновские аппроксимации для быстрой предварительной оценки кандидатов
    let newSolution: RouteState[];
    
    // Если много точек для вставки, используем предварительную фильтрацию (реже для скорости)
    if (removedPoints.length > 8 && iteration % 3 === 0) {
      // Генерируем несколько кандидатов и фильтруем через черновские аппроксимации (меньше попыток для скорости)
      const candidateSolutions: RouteState[][] = [];
      const candidateCount = Math.min(2, Math.floor(removedPoints.length / 5)); // меньше кандидатов
      for (let attempt = 0; attempt < candidateCount; attempt++) {
        const candidate = regretKInsertion(
          destroyedSolution,
          removedPoints,
          3,
          points,
          vehicles,
          settings,
          matrix
        );
        candidateSolutions.push(candidate);
      }
      
      // Быстрая предварительная оценка через черновские аппроксимации
      const prefiltered = candidateSolutions
        .map((sol, idx) => {
          // Используем упрощенную оценку через черновские аппроксимации
          let approxCost = 0;
          for (const route of sol) {
            const vehicle = vehicles.find(v => v.id === route.vehicleId);
            if (vehicle) {
              const evolutionState = toRouteEvolutionState(route, points);
              const routeCost = approximateCostWithChernoff(
                evolutionState,
                settings,
                points,
                vehicles,
                null // автоматический выбор для баланса скорость/точность
              );
              approxCost += routeCost;
            }
          }
          return { solution: sol, approxCost, index: idx };
        })
        .sort((a, b) => a.approxCost - b.approxCost)
        .slice(0, 1); // Берем лучший кандидат
      
      newSolution = prefiltered[0]?.solution || regretKInsertion(
        destroyedSolution,
        removedPoints,
        3,
        points,
        vehicles,
        settings,
        matrix
      );
    } else {
      // Для малого количества точек используем стандартный метод
      newSolution = regretKInsertion(
        destroyedSolution,
        removedPoints,
        3, // k = 3
        points,
        vehicles,
        settings,
        matrix
      );
    }
    
    // Шаг 3: Прием решения (simulated annealing)
    const currentCost = calculateSolutionCost(currentSolution, settings, points, vehicles, true, true, matrix, depot);
    const newCost = calculateSolutionCost(newSolution, settings, points, vehicles, true, true, matrix, depot);
    const Δcost = newCost - currentCost;
    
    const temperature = initialTemperature * (1 - iteration / maxIterations);
    const acceptProbability = Δcost < 0 ? 1 : Math.exp(-Δcost / temperature);
    
    // Подсчет очков для адаптации
    let score = 0;
    if (Δcost < 0) {
      score = σ3; // улучшение
    } else if (Δcost === 0) {
      score = σ2; // равное качество
    } else {
      score = σ1; // ухудшение
    }
    scores[operatorUsed] += score;
    
    if (Δcost < 0 || Math.random() < acceptProbability) {
      currentSolution = newSolution.map(route => ({ ...route }));
      
      if (newCost < bestCost) {
        bestSolution = newSolution.map(route => ({ ...route }));
        const improvement = ((bestCost - newCost) / bestCost * 100).toFixed(2);
        console.log(`Adaptive LNS: Итерация ${iteration + 1}, улучшение: ${bestCost.toFixed(2)} -> ${newCost.toFixed(2)} (${improvement}%)`);
        bestCost = newCost;
        noImprovementCount = 0; // Сброс счетчика при улучшении
      } else {
        noImprovementCount++;
      }
    } else {
      noImprovementCount++;
    }
    
    // Обновление весов каждые updateFrequency итераций
    if ((iteration + 1) % updateFrequency === 0 && iteration > 0) {
      // Обновляем веса
      weights.random = λ * weights.random + (1 - λ) * (usage.random > 0 ? scores.random / usage.random : weights.random);
      weights.worst = λ * weights.worst + (1 - λ) * (usage.worst > 0 ? scores.worst / usage.worst : weights.worst);
      weights.shaw = λ * weights.shaw + (1 - λ) * (usage.shaw > 0 ? scores.shaw / usage.shaw : weights.shaw);
      
      // Сбрасываем статистику
      usage.random = 0;
      usage.worst = 0;
      usage.shaw = 0;
      scores.random = 0;
      scores.worst = 0;
      scores.shaw = 0;
      
      console.log(`Adaptive LNS: Обновлены веса (итерация ${iteration + 1}): Random=${weights.random.toFixed(2)}, Worst=${weights.worst.toFixed(2)}, Shaw=${weights.shaw.toFixed(2)}`);
    }
  }
  
  // Финальное обновление прогресса
  if (progressCallback) {
    progressCallback(100);
  }
  
  return bestSolution;
}

/**
 * Tabu Search для локального улучшения решения
 */
function tabuSearch(
  initialSolution: RouteState[],
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint,
  maxIterationsOverride?: number,
  progressCallback?: (progress: number) => void
): RouteState[] {
  let current = initialSolution.map(route => ({ ...route }));
  let best = initialSolution.map(route => ({ ...route }));
  let bestCost = calculateSolutionCost(best, settings, points, vehicles, true, true, matrix, depot);
  
  const tabuList: Set<string> = new Set();
  const tabuTenure = 10;
  // Адаптивное количество итераций - используем переданное значение или вычисляем
  const pointCount = points.filter(p => p.type !== 'depot').length;
  const maxIterations = maxIterationsOverride ?? Math.min(
    Math.max(100, Math.floor(pointCount * 5)), // минимум 100, максимум pointCount * 5
    300 // но не более 300 для скорости
  );
  
  // Раннее прерывание
  let noImprovementCount = 0;
  const maxNoImprovement = Math.max(30, Math.floor(maxIterations / 5)); // 20% от maxIterations
  
  console.log(`Tabu Search: Начало локального улучшения (${maxIterations} итераций, ${pointCount} точек)`);
  
  // Функция для получения сигнатуры перемещения
  const getMoveSignature = (solution: RouteState[]): string => {
    return solution.map(route => route.points.join(',')).join('|');
  };
  
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    // Обновляем прогресс
    if (progressCallback && iteration % 5 === 0) {
      const progress = ((iteration + 1) / maxIterations) * 100;
      progressCallback(progress);
    }
    
    // Раннее прерывание при отсутствии улучшений
    if (noImprovementCount >= maxNoImprovement) {
      console.log(`Tabu Search: Раннее прерывание на итерации ${iteration + 1} (нет улучшений ${noImprovementCount} итераций)`);
      break;
    }
    let bestNeighbor: RouteState[] | null = null;
    let bestNeighborCost = Infinity;
    let bestMove: string | null = null;
    
    // 2-opt внутри маршрутов
    for (let rIdx = 0; rIdx < current.length; rIdx++) {
      const route = current[rIdx];
      if (route.points.length <= 3) continue; // слишком короткий маршрут
      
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
          
          const newSolution = [...current];
          newSolution[rIdx] = newRoute;
          
          const moveSig = getMoveSignature(newSolution);
          const cost = calculateSolutionCost(newSolution, settings, points, vehicles, true, true, matrix, depot);
          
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
        console.log(`Tabu Search: Итерация ${iteration + 1}, улучшение: ${bestCost.toFixed(2)} -> ${bestNeighborCost.toFixed(2)} (${improvement}%)`);
        bestCost = bestNeighborCost;
        noImprovementCount = 0; // Сброс счетчика при улучшении
      } else {
        noImprovementCount++;
      }
    } else {
      // Нет допустимых соседей - выходим
      noImprovementCount++;
      if (noImprovementCount >= maxNoImprovement) {
        break;
      }
    }
  }
  
  // Финальное обновление прогресса
  if (progressCallback) {
    progressCallback(100);
  }
  
  return best;
}

/**
 * Балансировка загрузки между маршрутами
 */
function balanceLoads(
  solution: RouteState[],
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint
): RouteState[] {
  if (solution.length <= 1 || !settings.balanceLoad) return solution;
  
  const balancedSolution = solution.map(route => ({ ...route }));
  
  // Рассчитываем средние значения
  const avgPoints = balancedSolution.reduce((sum, r) => sum + (r.points.length - 2), 0) / balancedSolution.length;
  const avgDistance = balancedSolution.reduce((sum, r) => sum + r.totalDistance, 0) / balancedSolution.length;
  const avgTime = balancedSolution.reduce((sum, r) => sum + r.totalTime, 0) / balancedSolution.length;
  
  const threshold = 1.3; // порог превышения среднего (30%)
  
  // Находим перегруженные маршруты
  const overloadedRoutes: number[] = [];
  for (let i = 0; i < balancedSolution.length; i++) {
    const route = balancedSolution[i];
    const pointsCount = route.points.length - 2;
    
    if (pointsCount > avgPoints * threshold ||
        route.totalDistance > avgDistance * threshold ||
        route.totalTime > avgTime * threshold) {
      overloadedRoutes.push(i);
    }
  }
  
  if (overloadedRoutes.length === 0) return balancedSolution;
  
  // Пытаемся переместить точки из перегруженных маршрутов (ограничиваем количество попыток для скорости)
  const maxBalanceAttempts = Math.min(5, overloadedRoutes.length * 2); // максимум 5 попыток
  let balanceAttempts = 0;
  
  for (const overloadedIdx of overloadedRoutes) {
    if (balanceAttempts >= maxBalanceAttempts) break; // Раннее прерывание для скорости
    
    const overloadedRoute = balancedSolution[overloadedIdx];
    if (overloadedRoute.points.length <= 3) continue;
    
    // Находим наименее загруженный маршрут
    let leastLoadedIdx = -1;
    let leastLoadedScore = Infinity;
    
    for (let i = 0; i < balancedSolution.length; i++) {
      if (i === overloadedIdx) continue;
      const route = balancedSolution[i];
      const score = (route.points.length - 2) + route.totalDistance / 10 + route.totalTime / 100;
      if (score < leastLoadedScore) {
        leastLoadedScore = score;
        leastLoadedIdx = i;
      }
    }
    
    if (leastLoadedIdx === -1) continue;
    
    // Пытаемся переместить точку (ограничиваем количество проверок)
    const maxPointChecks = Math.min(3, overloadedRoute.points.length - 2); // максимум 3 точки
    for (let pIdx = 1; pIdx < Math.min(overloadedRoute.points.length - 1, maxPointChecks + 1); pIdx++) {
      const pointId = overloadedRoute.points[pIdx];
      const point = points.find(p => p.id === pointId);
      if (!point || point.type === 'depot') continue;
      
      const targetRoute = balancedSolution[leastLoadedIdx];
      const targetVehicle = vehicles.find(v => v.id === targetRoute.vehicleId);
      if (!targetVehicle) continue;
      
      // Проверяем ограничения
      if (targetRoute.currentLoad + point.cargo.weight > targetVehicle.capacity ||
          targetRoute.currentVolume + point.cargo.volume > targetVehicle.volume) {
        continue;
      }
      
      // Перемещаем точку
      balancedSolution[overloadedIdx].points.splice(pIdx, 1);
      balancedSolution[overloadedIdx].currentLoad -= point.cargo.weight;
      balancedSolution[overloadedIdx].currentVolume -= point.cargo.volume;
      
      const insertPos = targetRoute.points.length - 1; // перед финальным депо
      balancedSolution[leastLoadedIdx].points.splice(insertPos, 0, pointId);
      balancedSolution[leastLoadedIdx].currentLoad += point.cargo.weight;
      balancedSolution[leastLoadedIdx].currentVolume += point.cargo.volume;
      
      // Пересчитываем времена
      const sourceVehicle = vehicles.find(v => v.id === overloadedRoute.vehicleId);
      if (sourceVehicle) {
        balancedSolution[overloadedIdx].arrivalTimes = recalculateArrivalTimes(
          balancedSolution[overloadedIdx].points,
          [],
          0,
          null,
          0,
          points,
          sourceVehicle,
          settings,
          matrix,
          depot
        );
      }
      
      balancedSolution[leastLoadedIdx].arrivalTimes = recalculateArrivalTimes(
        balancedSolution[leastLoadedIdx].points,
        [],
        0,
        null,
        0,
        points,
        targetVehicle,
        settings,
        matrix,
        depot
      );
      
      break; // Переместили одну точку, переходим к следующему перегруженному маршруту
    }
  }
  
  return balancedSolution;
}

/**
 * Конвертация RouteState[] в Route[]
 */
function convertRouteStatesToRoutes(
  routeStates: RouteState[],
  points: DeliveryPoint[],
  matrix: DistanceMatrix,
  depot: DeliveryPoint
): Route[] {
  const routes: Route[] = [];

  for (const routeState of routeStates) {
    if (routeState.points.length <= 2) {
      continue; // Только депо туда-обратно
    }
    
    const distances: number[] = [];
    const times: string[] = [];
    let totalDistance = 0;

    for (let i = 0; i < routeState.points.length - 1; i++) {
      const fromId = routeState.points[i];
      const toId = routeState.points[i + 1];
      
      const fromPoint = fromId === depot.id ? depot : points.find(p => p.id === fromId) || depot;
      const toPoint = toId === depot.id ? depot : points.find(p => p.id === toId) || depot;
      
      if (fromPoint && toPoint) {
        const distance = getDistance(fromPoint, toPoint, matrix);
        distances.push(distance);
        totalDistance += distance;
        
        const arrivalTime = routeState.arrivalTimes[i] || timeToMinutes('06:00');
        times.push(minutesToTime(arrivalTime));
      }
    }
    
    const totalTime = routeState.arrivalTimes[routeState.arrivalTimes.length - 1] 
      ? routeState.arrivalTimes[routeState.arrivalTimes.length - 1] - routeState.arrivalTimes[0]
      : 0;
    
    routes.push({
      vehicleId: routeState.vehicleId,
      points: routeState.points,
      distances,
      times,
      totalDistance: Math.round(totalDistance * 10) / 10,
      totalTime: Math.round(totalTime),
      // routeCoordinates не заполняем - RouteLine сам получит маршрут через OSRM по дорогам
      routeCoordinates: undefined
    });
  }
  
  return routes;
}

/**
 * Callback для обновления прогресса оптимизации
 */
export interface ProgressCallback {
  startProgress?: (stageNames: string[]) => void;
  updateStage?: (stageName: string, status: 'pending' | 'running' | 'completed' | 'error', progress?: number) => void;
  completeStage?: (stageName: string, duration?: number) => void;
  setStageError?: (stageName: string) => void;
}

/**
 * Основной алгоритм оптимизации маршрутов с адаптивным выбором стратегии
 * Этап 1: Clarke-Wright Savings Algorithm
 * Этап 2: Large Neighborhood Search для улучшения решения (опционально)
 * Этап 3: Tabu Search для локального улучшения (опционально)
 * Этап 4: Балансировка загрузки (опционально)
 */
export function optimizeRoutes(
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings,
  progressCallback?: ProgressCallback
): Route[] {
  const depot = getDepot(points);
  if (!depot) {
    throw new Error('Не найдена база (depot)');
  }
  
  const activeVehicles = vehicles.filter(v => v.isActive);
  if (activeVehicles.length === 0) {
    throw new Error('Нет активных транспортных средств');
  }
  
  const pointCount = points.filter(p => p.type !== 'depot').length;
  
  // Выбор стратегии оптимизации
  const strategy = selectOptimizationStrategy(pointCount, settings);
  const strategyConfig = getStrategyConfig(strategy);
  
  console.log(`Стратегия оптимизации: ${strategy} (${strategyConfig.description})`);
  console.log(`Количество точек: ${pointCount}, Водителей: ${activeVehicles.length}`);
  
  // Очищаем кэш перед новой оптимизацией
  costCache.clear();
  
  // Создаем матрицу расстояний заранее (быстро, без API запросов)
  const matrix = createDistanceMatrixFast(points);
  
  const startTime = performance.now();
  
  // Определяем этапы на основе стратегии
  const stages: string[] = ['Clarke-Wright Savings'];
  if (strategyConfig.useLNS) stages.push('Large Neighborhood Search');
  if (strategyConfig.useTabuSearch && pointCount <= 100) stages.push('Tabu Search');
  if (strategyConfig.useBalanceLoad && settings.balanceLoad) stages.push('Балансировка загрузки');
  stages.push('Конвертация маршрутов');
  
  // Запускаем прогресс (с небольшой задержкой для React)
  if (progressCallback?.startProgress) {
    console.log('Запуск прогресса с этапами:', stages);
    // Используем setTimeout для асинхронного обновления React состояния
    setTimeout(() => {
      progressCallback.startProgress!(stages);
    }, 0);
  } else {
    console.warn('Progress callback не установлен');
  }
  
  console.log('Этап 1: Clarke-Wright Savings Algorithm');
  // Небольшая задержка перед обновлением первого этапа
  setTimeout(() => {
    progressCallback?.updateStage?.('Clarke-Wright Savings', 'running', 0);
  }, 10);
  
  const cwStartTime = performance.now();
  // Этап 1: Clarke-Wright Savings для начального решения
  let currentSolution = clarkeWrightSavings(points, vehicles, settings, matrix);
  const cwDuration = performance.now() - cwStartTime;
  
  setTimeout(() => {
    progressCallback?.completeStage?.('Clarke-Wright Savings', cwDuration);
  }, 0);
  console.log(`Начальное решение: ${currentSolution.length} маршрутов`);
  
  // Этап 2: Adaptive Large Neighborhood Search (если включено в стратегии)
  if (strategyConfig.useLNS) {
    const lnsIterations = strategyConfig.lnsIterations(pointCount);
    console.log(`Этап 2: Adaptive Large Neighborhood Search (${lnsIterations} итераций)`);
    
    progressCallback?.updateStage?.('Large Neighborhood Search', 'running', 0);
    const lnsStartTime = performance.now();
    
    currentSolution = largeNeighborhoodSearch(
      currentSolution,
      points,
      vehicles,
      settings,
      matrix,
      depot,
      lnsIterations,
      (progress) => {
        progressCallback?.updateStage?.('Large Neighborhood Search', 'running', progress);
      }
    );
    
    const lnsDuration = performance.now() - lnsStartTime;
    progressCallback?.completeStage?.('Large Neighborhood Search', lnsDuration);
    console.log(`LNS решение: ${currentSolution.length} маршрутов`);
  } else {
    console.log('LNS пропущен (стратегия FASTEST)');
  }
  
  // Этап 3: Tabu Search (если включено в стратегии)
  if (strategyConfig.useTabuSearch && pointCount <= 100) {
    const tabuIterations = strategyConfig.tabuIterations(pointCount);
    console.log(`Этап 3: Tabu Search (${tabuIterations} итераций)`);
    
    setTimeout(() => {
      progressCallback?.updateStage?.('Tabu Search', 'running', 0);
    }, 0);
    
    const tabuStartTime = performance.now();
    
    currentSolution = tabuSearch(
      currentSolution,
      points,
      vehicles,
      settings,
      matrix,
      depot,
      tabuIterations,
      (progress) => {
        progressCallback?.updateStage?.('Tabu Search', 'running', progress);
      }
    );
    
    const tabuDuration = performance.now() - tabuStartTime;
    setTimeout(() => {
      progressCallback?.completeStage?.('Tabu Search', tabuDuration);
    }, 0);
    console.log(`Tabu Search решение: ${currentSolution.length} маршрутов`);
  } else if (strategyConfig.useTabuSearch && pointCount > 100) {
    console.log(`Tabu Search пропущен (${pointCount} точек - слишком много для быстрой работы)`);
  }
  
  // Этап 4: Балансировка загрузки (если включено в стратегии)
  if (strategyConfig.useBalanceLoad && settings.balanceLoad) {
    console.log('Этап 4: Балансировка загрузки');
    
    setTimeout(() => {
      progressCallback?.updateStage?.('Балансировка загрузки', 'running', 0);
    }, 0);
    
    const balanceStartTime = performance.now();
    
    currentSolution = balanceLoads(
      currentSolution,
      points,
      vehicles,
      settings,
      matrix,
      depot
    );
    
    const balanceDuration = performance.now() - balanceStartTime;
    setTimeout(() => {
      progressCallback?.completeStage?.('Балансировка загрузки', balanceDuration);
    }, 0);
    console.log(`Сбалансированное решение: ${currentSolution.length} маршрутов`);
  }
  
  // Конвертация маршрутов
  setTimeout(() => {
    progressCallback?.updateStage?.('Конвертация маршрутов', 'running', 0);
  }, 0);
  
  const convertStartTime = performance.now();
  
  const convertDuration = performance.now() - convertStartTime;
  setTimeout(() => {
    progressCallback?.completeStage?.('Конвертация маршрутов', convertDuration);
  }, 0);
  
  const endTime = performance.now();
  const executionTime = endTime - startTime;
  
  console.log(`Оптимизация завершена за ${executionTime.toFixed(0)} мс (лимит: ${strategyConfig.maxTime} мс)`);
  
  // Конвертация RouteState в Route
  return convertRouteStatesToRoutes(currentSolution, points, matrix, depot);
}

