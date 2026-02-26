import { DeliveryPoint, Vehicle, OptimizationSettings, RouteState, DistanceMatrix } from '../types/optimization.types';
import { getDepot, timeToMinutes, calculateStraightDistance } from '../utils/helpers';

/**
 * Clarke-Wright Savings Algorithm
 */
export function clarkeWrightSavings(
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

  // Инициализация: создаем отдельный маршрут для каждой точки
  const routes: RouteState[] = [];
  const startTime = timeToMinutes('06:00');

  for (const point of deliveryPoints) {
    const vehicle = activeVehicles[0]; // Простое распределение
    const timeToPoint = getTravelTime(depot, point, startTime, matrix);
    const timeFromPoint = getTravelTime(point, depot, startTime + timeToPoint, matrix);
    const arrivalTime = startTime + timeToPoint;
    const returnTime = Math.max(arrivalTime, timeToMinutes(point.timeWindow.start)) + 
                      settings.loadingTime + timeFromPoint;

    routes.push({
      vehicleId: vehicle.id,
      points: [depot.id, point.id, depot.id],
      currentLoad: point.cargo.weight,
      currentVolume: point.cargo.volume,
      arrivalTimes: [startTime, arrivalTime, returnTime],
      totalDistance: getDistance(depot, point, matrix) + getDistance(point, depot, matrix),
      totalTime: returnTime - startTime,
    });
  }

  // Расчет матрицы экономии
  const savings = calculateSavingsMatrix(deliveryPoints, depot, matrix);
  savings.sort((a, b) => b.savings - a.savings);

  // Объединение маршрутов
  for (const saving of savings) {
    const routeI = routes.find(r => 
      r.points.includes(saving.pointI.id) && !r.points.includes(saving.pointJ.id)
    );
    const routeJ = routes.find(r => 
      r.points.includes(saving.pointJ.id) && !r.points.includes(saving.pointI.id)
    );

    if (!routeI || !routeJ) continue;

    // Проверка возможности объединения
    const vehicle = activeVehicles.find(v => v.id === routeI.vehicleId) || activeVehicles[0];
    const combinedLoad = routeI.currentLoad + routeJ.currentLoad;
    const combinedVolume = routeI.currentVolume + routeJ.currentVolume;

    if (combinedLoad > vehicle.capacity || combinedVolume > vehicle.volume) continue;

    // Объединение маршрутов
    const mergedRoute: RouteState = {
      vehicleId: vehicle.id,
      points: [
        ...routeI.points.slice(0, -1), // Без последнего депо
        ...routeJ.points.slice(1), // Без первого депо
      ],
      currentLoad: combinedLoad,
      currentVolume: combinedVolume,
      arrivalTimes: [],
      totalDistance: routeI.totalDistance + routeJ.totalDistance - saving.savings,
      totalTime: 0,
    };

    // Пересчет времен прибытия
    let currentTime = startTime;
    mergedRoute.arrivalTimes = [currentTime];

    for (let i = 1; i < mergedRoute.points.length; i++) {
      const pointId = mergedRoute.points[i];
      const point = pointId === depot.id ? depot : points.find(p => p.id === pointId);
      if (!point) continue;

      const prevPointId = mergedRoute.points[i - 1];
      const prevPoint = prevPointId === depot.id ? depot : points.find(p => p.id === prevPointId);
      if (!prevPoint) continue;

      const travelTime = getTravelTime(prevPoint, point, currentTime, matrix);
      currentTime += travelTime;

      if (point.type !== 'depot') {
        const timeWindowStart = timeToMinutes(point.timeWindow.start);
        currentTime = Math.max(currentTime, timeWindowStart);
        currentTime += settings.loadingTime;
      }

      mergedRoute.arrivalTimes.push(currentTime);
    }

    mergedRoute.totalTime = currentTime - startTime;

    // Удаляем старые маршруты и добавляем объединенный
    const routeIIndex = routes.indexOf(routeI);
    const routeJIndex = routes.indexOf(routeJ);
    routes.splice(Math.max(routeIIndex, routeJIndex), 1);
    routes.splice(Math.min(routeIIndex, routeJIndex), 1);
    routes.push(mergedRoute);
  }

  return routes;
}

interface SavingsPair {
  pointI: DeliveryPoint;
  pointJ: DeliveryPoint;
  savings: number;
}

function calculateSavingsMatrix(
  deliveryPoints: DeliveryPoint[],
  depot: DeliveryPoint,
  matrix: DistanceMatrix
): SavingsPair[] {
  const savings: SavingsPair[] = [];

  for (let i = 0; i < deliveryPoints.length; i++) {
    for (let j = i + 1; j < deliveryPoints.length; j++) {
      const pi = deliveryPoints[i];
      const pj = deliveryPoints[j];

      const d0i = getDistance(depot, pi, matrix);
      const dj0 = getDistance(pj, depot, matrix);
      const dij = getDistance(pi, pj, matrix);
      const savingsValue = d0i + dj0 - dij;

      savings.push({
        pointI: pi,
        pointJ: pj,
        savings: savingsValue,
      });
    }
  }

  return savings;
}

function getDistance(from: DeliveryPoint, to: DeliveryPoint, matrix: DistanceMatrix): number {
  if (from.id === to.id) return 0;
  const key = `${from.id}-${to.id}`;
  return matrix.distances.get(key) || calculateStraightDistance(from.coordinates, to.coordinates);
}

function getTravelTime(
  from: DeliveryPoint,
  to: DeliveryPoint,
  startTime: number,
  matrix: DistanceMatrix
): number {
  if (from.id === to.id) return 0;
  const key = `${from.id}-${to.id}`;
  return matrix.travelTimes.get(key) || 
         Math.ceil((calculateStraightDistance(from.coordinates, to.coordinates) / 40) * 60);
}

