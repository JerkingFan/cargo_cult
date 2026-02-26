import { DeliveryPoint, Priority, DistanceMatrix, RouteState, Vehicle, OptimizationSettings } from '../types/optimization.types';

/**
 * Конвертация времени HH:mm в минуты от начала дня
 */
export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Конвертация минут в формат HH:mm
 */
export function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

/**
 * Получение приоритета точки
 */
export function getPriorityValue(priority: Priority): number {
  switch (priority) {
    case 'high': return 3;
    case 'medium': return 2;
    case 'low': return 1;
    default: return 1;
  }
}

/**
 * Получение депо (базы) из списка точек
 */
export function getDepot(points: DeliveryPoint[]): DeliveryPoint | null {
  return points.find(p => p.type === 'depot') || null;
}

/**
 * Вычисление прямого расстояния между двумя точками (Haversine формула)
 */
export function calculateStraightDistance(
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
 * Получение расстояния между точками из матрицы или расчет
 */
export function getDistance(
  from: DeliveryPoint,
  to: DeliveryPoint,
  matrix: DistanceMatrix
): number {
  if (from.id === to.id) return 0;
  return matrix.distances.get(`${from.id}-${to.id}`) || calculateStraightDistance(from.coordinates, to.coordinates);
}

/**
 * Получение времени движения между точками (минуты)
 */
export function getTravelTime(
  from: DeliveryPoint,
  to: DeliveryPoint,
  _startTime: number,
  matrix: DistanceMatrix
): number {
  if (from.id === to.id) return 0;
  return matrix.travelTimes.get(`${from.id}-${to.id}`) || Math.ceil((calculateStraightDistance(from.coordinates, to.coordinates) / 40) * 60);
}

/**
 * Пересчет времени прибытия для всех точек маршрута после вставки
 */
export function recalculateArrivalTimes(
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
  
  if (newPoint) {
    newArrivalTimes.splice(insertPosition + 1, 0, newArrivalTime);
    const timeWindowStart = timeToMinutes(newPoint.timeWindow.start);
    let currentTime = Math.max(newArrivalTime, timeWindowStart) + serviceTime;
    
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
      
      if (arrivalTime < pointWindowStart) {
        arrivalTime = pointWindowStart;
      }
      
      if (arrivalTime > pointWindowEnd) {
        const oldTime = newArrivalTimes[i];
        if (oldTime && oldTime <= pointWindowEnd) {
          arrivalTime = oldTime;
        }
      }
      
      newArrivalTimes[i] = arrivalTime;
      currentTime = Math.max(arrivalTime, pointWindowStart) + serviceTime;
    }
  } else {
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
 * Получение максимального расстояния от депо в маршруте
 */
export function getMaxDistanceFromDepot(
  routePoints: string[],
  points: DeliveryPoint[],
  matrix: DistanceMatrix,
  depot: DeliveryPoint
): number {
  let maxDistance = 0;
  
  for (const pointId of routePoints) {
    if (pointId === depot.id) continue;
    const point = points.find(p => p.id === pointId);
    if (!point) continue;
    
    const distance = getDistance(depot, point, matrix);
    maxDistance = Math.max(maxDistance, distance);
  }
  
  return maxDistance;
}

/**
 * Проверка ограничений маршрута
 */
export function checkRouteConstraints(
  route: RouteState,
  vehicle: Vehicle,
  points: DeliveryPoint[],
  settings: OptimizationSettings,
  matrix: DistanceMatrix,
  depot: DeliveryPoint
): boolean {
  // Проверка емкости
  if (route.currentLoad > vehicle.capacity) return false;
  if (route.currentVolume > vehicle.volume) return false;
  
  // Проверка времени работы водителя
  const maxDriverTimeMinutes = (settings.maxDriverTime || 8) * 60;
  if (route.totalTime > maxDriverTimeMinutes) return false;
  
  // Проверка максимальной длины маршрута
  const maxRouteLength = settings.maxRouteLength || 200;
  if (route.totalDistance > maxRouteLength) return false;
  
  // Проверка временных окон
  for (let i = 1; i < route.points.length - 1; i++) {
    const pointId = route.points[i];
    const point = points.find(p => p.id === pointId);
    if (!point || point.type === 'depot') continue;
    
    const arrivalTime = route.arrivalTimes[i] || 0;
    const windowEnd = timeToMinutes(point.timeWindow.end);
    
    if (settings.strictTimeWindows && arrivalTime > windowEnd) {
      return false;
    }
  }
  
  return true;
}

/**
 * Генерация хеша для точек
 */
export function hashPoints(points: DeliveryPoint[]): string {
  const sorted = [...points].sort((a, b) => a.id.localeCompare(b.id));
  const data = sorted.map(p => `${p.id}:${p.coordinates.join(',')}`).join('|');
  return Buffer.from(data).toString('base64').substring(0, 32);
}

/**
 * Генерация хеша для транспорта
 */
export function hashVehicles(vehicles: any[]): string {
  const sorted = [...vehicles].sort((a, b) => a.id.localeCompare(b.id));
  const data = sorted.map(v => `${v.id}:${v.capacity}`).join('|');
  return Buffer.from(data).toString('base64').substring(0, 32);
}

/**
 * Генерация хеша для настроек
 */
export function hashSettings(settings: any): string {
  const data = JSON.stringify(settings);
  return Buffer.from(data).toString('base64').substring(0, 32);
}

