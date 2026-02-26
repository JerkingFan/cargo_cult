import {
  DeliveryPoint,
  Vehicle,
  OptimizationSettings,
  Route,
  RouteState,
  DistanceMatrix,
} from '../types/optimization.types';
import { clarkeWrightSavings } from './clarke-wright.service';
import { getCachedRoutes, setCachedRoutes, generateCacheKey } from '../cache/redis.cache';
import { hashPoints, hashVehicles, hashSettings, minutesToTime } from '../utils/helpers';
import { logger } from '../utils/logger';
import { getDepot } from '../utils/helpers';

/**
 * Создание матрицы расстояний
 */
function createDistanceMatrix(points: DeliveryPoint[]): DistanceMatrix {
  const distances = new Map<string, number>();
  const travelTimes = new Map<string, number>();
  const avgSpeed = 40; // км/ч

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

function calculateStraightDistance(
  coord1: [number, number],
  coord2: [number, number]
): number {
  const R = 6371;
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
 * Конвертация RouteState в Route
 */
function convertRouteStatesToRoutes(
  routeStates: RouteState[],
  points: DeliveryPoint[],
  matrix: DistanceMatrix,
  depot: DeliveryPoint
): Route[] {
  const routes: Route[] = [];

  for (const routeState of routeStates) {
    if (routeState.points.length <= 2) continue;

    const distances: number[] = [];
    const times: string[] = [];
    let totalDistance = 0;

    for (let i = 0; i < routeState.points.length - 1; i++) {
      const fromId = routeState.points[i];
      const toId = routeState.points[i + 1];

      const fromPoint = fromId === depot.id ? depot : points.find(p => p.id === fromId) || depot;
      const toPoint = toId === depot.id ? depot : points.find(p => p.id === toId) || depot;

      const key = `${fromPoint.id}-${toPoint.id}`;
      const distance = matrix.distances.get(key) || 0;
      distances.push(distance);
      totalDistance += distance;

      const arrivalTime = routeState.arrivalTimes[i] || 0;
      times.push(minutesToTime(arrivalTime));
    }

    routes.push({
      vehicleId: routeState.vehicleId,
      points: routeState.points,
      distances,
      times,
      totalDistance: Math.round(totalDistance * 10) / 10,
      totalTime: Math.round(routeState.totalTime),
    });
  }

  return routes;
}

/**
 * Основная функция оптимизации маршрутов
 */
export async function optimizeRoutes(
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings
): Promise<Route[]> {
  const startTime = Date.now();

  // Проверка кэша
  const pointsHash = hashPoints(points);
  const vehiclesHash = hashVehicles(vehicles);
  const settingsHash = hashSettings(settings);
  const cacheKey = generateCacheKey(pointsHash, vehiclesHash, settingsHash);

  const cached = await getCachedRoutes(cacheKey);
  if (cached) {
    logger.info('Using cached optimization result');
    return cached;
  }

  // Получение депо (нужно для LNS и Tabu Search)
  const depot = getDepot(points);
  if (!depot) throw new Error('Не найдена база (depot)');

  // Создание матрицы расстояний
  const matrix = createDistanceMatrix(points);

  // Clarke-Wright Savings Algorithm
  let solution = clarkeWrightSavings(points, vehicles, settings, matrix);

  // LNS и Tabu Search при необходимости
  if (settings.strategy === 'BALANCED' || settings.strategy === 'OPTIMAL') {
    try {
      const { largeNeighborhoodSearch } = await import('./lns.service');
      const maxIterations = settings.strategy === 'OPTIMAL' 
        ? Math.min(1000, Math.max(400, Math.floor((points.length - 1) * 20)))
        : Math.min(400, Math.max(200, Math.floor((points.length - 1) * 10)));
      
      logger.info(`Applying LNS with ${maxIterations} iterations`);
      solution = largeNeighborhoodSearch(
        solution,
        points,
        vehicles,
        settings,
        matrix,
        depot,
        maxIterations
      );
    } catch (error: any) {
      logger.warn(`LNS failed: ${error.message}, using Clarke-Wright solution`);
    }
  }

  if (settings.strategy === 'OPTIMAL') {
    try {
      const { tabuSearch } = await import('./tabu-search.service');
      const maxIterations = Math.min(300, Math.max(100, Math.floor((points.length - 1) * 5)));
      
      logger.info(`Applying Tabu Search with ${maxIterations} iterations`);
      solution = tabuSearch(
        solution,
        points,
        vehicles,
        settings,
        matrix,
        depot,
        maxIterations
      );
    } catch (error: any) {
      logger.warn(`Tabu Search failed: ${error.message}, using previous solution`);
    }
  }

  // Конвертация в формат Route

  const routes = convertRouteStatesToRoutes(solution, points, matrix, depot);

  // Сохранение в кэш (1 час)
  await setCachedRoutes(cacheKey, routes, 3600);

  const executionTime = Date.now() - startTime;
  logger.info(`Optimization completed in ${executionTime}ms`);

  return routes;
}

