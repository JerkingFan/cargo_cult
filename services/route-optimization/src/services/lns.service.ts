/**
 * Large Neighborhood Search (LNS) для улучшения решений
 */
import {
  RouteState,
  DeliveryPoint,
  Vehicle,
  OptimizationSettings,
  DistanceMatrix,
} from '../types/optimization.types';
import {
  timeToMinutes,
  getDepot,
  getDistance,
  getTravelTime,
  recalculateArrivalTimes,
} from '../utils/helpers';
import { calculateSolutionCost } from './cost-calculator.service';
import { logger } from '../utils/logger';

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
 * Расчет стоимости вставки точки в маршрут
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
  const nextPointId = routeState.points[insertPosition + 1];
  
  const prevPoint = points.find(p => p.id === prevPointId);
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
    const maxAllowedWait = Math.max(settings.maxIdleTime || 30, 120);
    if (waitTime > maxAllowedWait) {
      return null;
    }
    arrivalTime = timeWindowStart;
  }
  
  // Проверка временного окна
  if (settings.strictTimeWindows && arrivalTime > timeWindowEnd) {
    return null;
  } else if (!settings.strictTimeWindows && arrivalTime > timeWindowEnd + 60) {
    return null;
  }
  
  // Расчет изменения расстояния и времени
  const distancePrevToNew = getDistance(prevPoint, newPoint, matrix);
  const distanceNewToNext = nextPoint ? getDistance(newPoint, nextPoint, matrix) : 0;
  const distancePrevToNext = nextPoint ? getDistance(prevPoint, nextPoint, matrix) : 0;
  
  const timePrevToNew = getTravelTime(prevPoint, newPoint, currentTime, matrix);
  const serviceTime = settings.loadingTime;
  const timeNewToNext = nextPoint ? getTravelTime(newPoint, nextPoint, arrivalTime + serviceTime, matrix) : 0;
  const timePrevToNext = nextPoint ? getTravelTime(prevPoint, nextPoint, currentTime, matrix) : 0;
  
  const distanceDelta = distancePrevToNew + distanceNewToNext - distancePrevToNext;
  const timeDelta = timePrevToNew + timeNewToNext - timePrevToNext + serviceTime;
  
  // Штрафы
  const earlyPenalty = Math.max(0, timeWindowStart - arrivalTime) * 0.1;
  const latePenalty = Math.max(0, arrivalTime - timeWindowEnd) * 10;
  
  const α = 0.4;
  const β = 0.4;
  const γ = 0.2;
  
  const cost = α * distanceDelta + β * timeDelta + γ * (earlyPenalty + latePenalty);
  
  return {
    cost,
    position: insertPosition,
    vehicleIndex: -1,
    arrivalTime,
    waitTime,
    distanceDelta,
    timeDelta
  };
}

/**
 * Random Removal - удаление случайных точек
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
  
  const newSolution: RouteState[] = [];
  for (const route of solution) {
    const newPoints = route.points.filter(id => !removedIds.includes(id));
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
 * Worst Removal - удаление "дорогих" точек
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
    
    const costWith = calculateSolutionCost(solution, settings, points, vehicles, false, matrix, depot);
    const costWithout = calculateSolutionCost(solutionWithoutPoint, settings, points, vehicles, false, matrix, depot);
    const pointCost = costWith - costWithout;
    
    pointCosts.push({ point, cost: pointCost });
  }
  
  pointCosts.sort((a, b) => b.cost - a.cost);
  const removedPoints = pointCosts.slice(0, Math.min(q, pointCosts.length)).map(item => item.point);
  const removedIds = new Set(removedPoints.map(p => p.id));
  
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
 * Shaw Removal - удаление похожих точек
 */
function shawRemoval(
  solution: RouteState[],
  q: number,
  points: DeliveryPoint[],
  matrix: DistanceMatrix
): { removedPoints: DeliveryPoint[]; newSolution: RouteState[] } {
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
  
  let maxDistance = 0;
  let maxTimeDiff = 0;
  
  for (const point of points) {
    if (point.type === 'depot') continue;
    const dist = getDistance(seedPoint, point, matrix);
    maxDistance = Math.max(maxDistance, dist);
    
    const timeDiff = Math.abs(
      timeToMinutes(point.timeWindow.end) - timeToMinutes(seedPoint.timeWindow.end)
    );
    maxTimeDiff = Math.max(maxTimeDiff, timeDiff);
  }
  
  maxDistance = Math.max(maxDistance, 1);
  maxTimeDiff = Math.max(maxTimeDiff, 1);
  
  const similarities: Array<{ point: DeliveryPoint; similarity: number }> = [];
  const α = 0.4;
  const β = 0.6;
  
  for (const pointId of allPointIds) {
    const point = points.find(p => p.id === pointId);
    if (!point || point.type === 'depot') continue;
    
    const distance = getDistance(seedPoint, point, matrix);
    const timeDiff = Math.abs(
      timeToMinutes(point.timeWindow.end) - timeToMinutes(seedPoint.timeWindow.end)
    );
    
    const similarity = 
      α * (distance / maxDistance) +
      β * (timeDiff / maxTimeDiff);
    
    similarities.push({ point, similarity });
  }
  
  similarities.sort((a, b) => a.similarity - b.similarity);
  const removedPoints = similarities.slice(0, Math.min(q, similarities.length)).map(item => item.point);
  const removedIds = new Set(removedPoints.map(p => p.id));
  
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
 * Regret-k Insertion для восстановления маршрутов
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
  const depot = getDepot(points);
  if (!depot) throw new Error('Не найдена база (depot)');
  
  while (unassignedPoints.length > 0) {
    const regretValues: Array<{
      point: DeliveryPoint;
      regret: number;
      bestInsertion: InsertionCost;
      bestVehicleIndex: number;
    }> = [];
    
    for (const point of unassignedPoints) {
      const insertionCosts: Array<{ cost: number; insertion: InsertionCost; vehicleIndex: number }> = [];
      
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
      
      if (insertionCosts.length === 0) continue;
      
      insertionCosts.sort((a, b) => a.cost - b.cost);
      
      if (insertionCosts.length === 1) {
        regretValues.push({
          point,
          regret: Infinity,
          bestInsertion: insertionCosts[0].insertion,
          bestVehicleIndex: insertionCosts[0].vehicleIndex
        });
      } else {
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
    
    if (regretValues.length === 0) break;
    
    regretValues.sort((a, b) => b.regret - a.regret);
    const selected = regretValues[0];
    
    const routeState = newSolution[selected.bestVehicleIndex];
    const point = selected.point;
    
    routeState.points.splice(selected.bestInsertion.position + 1, 0, point.id);
    routeState.currentLoad += point.cargo.weight;
    routeState.currentVolume += point.cargo.volume;
    
    const timeWindowStart = timeToMinutes(point.timeWindow.start);
    const actualArrivalTime = Math.max(selected.bestInsertion.arrivalTime, timeWindowStart);
    
    const vehicle = activeVehicles.find(v => v.id === routeState.vehicleId) || activeVehicles[0];
    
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
    
    const index = unassignedPoints.findIndex(p => p.id === point.id);
    if (index >= 0) {
      unassignedPoints.splice(index, 1);
    }
  }
  
  return newSolution;
}

/**
 * Adaptive Large Neighborhood Search
 */
export function largeNeighborhoodSearch(
  initialSolution: RouteState[],
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint,
  maxIterationsOverride?: number
): RouteState[] {
  let bestSolution = initialSolution.map(route => ({ ...route }));
  let currentSolution = initialSolution.map(route => ({ ...route }));
  
  const deliveryPoints = points.filter(p => p.type !== 'depot');
  const pointCount = deliveryPoints.length;
  const maxIterations = maxIterationsOverride ?? Math.min(
    Math.max(200, Math.floor(pointCount * 15)),
    800
  );
  
  const initialTemperature = 1000;
  const qMin = Math.max(1, Math.floor(0.1 * deliveryPoints.length));
  const qMax = Math.max(qMin, Math.floor(0.4 * deliveryPoints.length));
  
  let noImprovementCount = 0;
  const maxNoImprovement = Math.max(50, Math.floor(maxIterations / 10));
  let bestCost = calculateSolutionCost(bestSolution, settings, points, vehicles, true, matrix, depot);
  
  // Adaptive LNS: веса для операторов разрушения
  let weights = {
    random: 1.0,
    worst: 1.0,
    shaw: 1.0
  };
  
  const usage = { random: 0, worst: 0, shaw: 0 };
  const scores = { random: 0, worst: 0, shaw: 0 };
  const σ1 = 1.0;
  const σ2 = 2.0;
  const σ3 = 3.0;
  const updateFrequency = 100;
  const λ = 0.8;
  
  logger.info(`LNS: Starting improvement (${maxIterations} iterations, ${pointCount} points)`);
  
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    if (noImprovementCount >= maxNoImprovement) {
      logger.info(`LNS: Early termination at iteration ${iteration + 1} (no improvement for ${noImprovementCount} iterations)`);
      break;
    }
    
    // Разрушение
    const q = Math.floor(qMin + Math.random() * (qMax - qMin));
    const totalWeight = weights.random + weights.worst + weights.shaw;
    const probRandom = weights.random / totalWeight;
    const probWorst = weights.worst / totalWeight;
    
    const rand = Math.random();
    let removedPoints: DeliveryPoint[];
    let destroyedSolution: RouteState[];
    let operatorUsed: 'random' | 'worst' | 'shaw';
    
    if (rand < probRandom) {
      operatorUsed = 'random';
      const result = randomRemoval(currentSolution, q, points);
      removedPoints = result.removedPoints;
      destroyedSolution = result.newSolution;
    } else if (rand < probRandom + probWorst) {
      operatorUsed = 'worst';
      const result = worstRemoval(currentSolution, q, points, settings, matrix, depot, vehicles);
      removedPoints = result.removedPoints;
      destroyedSolution = result.newSolution;
    } else {
      operatorUsed = 'shaw';
      const result = shawRemoval(currentSolution, q, points, matrix);
      removedPoints = result.removedPoints;
      destroyedSolution = result.newSolution;
    }
    
    usage[operatorUsed]++;
    
    // Восстановление
    const newSolution = regretKInsertion(
      destroyedSolution,
      removedPoints,
      3,
      points,
      vehicles,
      settings,
      matrix
    );
    
    // Прием решения (simulated annealing)
    const currentCost = calculateSolutionCost(currentSolution, settings, points, vehicles, true, matrix, depot);
    const newCost = calculateSolutionCost(newSolution, settings, points, vehicles, true, matrix, depot);
    const Δcost = newCost - currentCost;
    
    const temperature = initialTemperature * (1 - iteration / maxIterations);
    const acceptProbability = Δcost < 0 ? 1 : Math.exp(-Δcost / temperature);
    
    let score = 0;
    if (Δcost < 0) {
      score = σ3;
    } else if (Δcost === 0) {
      score = σ2;
    } else {
      score = σ1;
    }
    scores[operatorUsed] += score;
    
    if (Δcost < 0 || Math.random() < acceptProbability) {
      currentSolution = newSolution.map(route => ({ ...route }));
      
      if (newCost < bestCost) {
        bestSolution = newSolution.map(route => ({ ...route }));
        const improvement = ((bestCost - newCost) / bestCost * 100).toFixed(2);
        logger.info(`LNS: Iteration ${iteration + 1}, improvement: ${bestCost.toFixed(2)} -> ${newCost.toFixed(2)} (${improvement}%)`);
        bestCost = newCost;
        noImprovementCount = 0;
      } else {
        noImprovementCount++;
      }
    } else {
      noImprovementCount++;
    }
    
    // Обновление весов
    if ((iteration + 1) % updateFrequency === 0 && iteration > 0) {
      weights.random = λ * weights.random + (1 - λ) * (usage.random > 0 ? scores.random / usage.random : weights.random);
      weights.worst = λ * weights.worst + (1 - λ) * (usage.worst > 0 ? scores.worst / usage.worst : weights.worst);
      weights.shaw = λ * weights.shaw + (1 - λ) * (usage.shaw > 0 ? scores.shaw / usage.shaw : weights.shaw);
      
      usage.random = 0;
      usage.worst = 0;
      usage.shaw = 0;
      scores.random = 0;
      scores.worst = 0;
      scores.shaw = 0;
      
      logger.info(`LNS: Updated weights (iteration ${iteration + 1}): Random=${weights.random.toFixed(2)}, Worst=${weights.worst.toFixed(2)}, Shaw=${weights.shaw.toFixed(2)}`);
    }
  }
  
  return bestSolution;
}

