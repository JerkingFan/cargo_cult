import { DeliveryPoint, Vehicle, Route, OptimizationSettings } from '@/types';
import { post, LONG_REQUEST_TIMEOUT_MS } from '@/lib/api-client';

/**
 * Интерфейс для callback прогресса
 */
export interface ProgressCallback {
  startProgress?: (total: number) => void;
  updateStage?: (stage: string) => void;
  completeStage?: () => void;
  setStageError?: (error: string) => void;
}

/**
 * Функция расчета оптимальных маршрутов через Route Optimization Service
 */
export async function calculateOptimalRoutes(
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings,
  progressCallback?: ProgressCallback
): Promise<Route[]> {
  try {
    progressCallback?.updateStage?.('Отправка запроса на оптимизацию...');
    
    // Синхронный эндпоинт; длинный таймаут для тяжёлой оптимизации
    const response = await post<{ routes: Route[] }>(
      '/api/optimization',
      {
        points,
        vehicles: vehicles.filter(v => v.isActive),
        settings,
      },
      { timeoutMs: LONG_REQUEST_TIMEOUT_MS }
    );

    progressCallback?.completeStage?.();
    return response.routes || [];
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Неизвестная ошибка';
    console.error('Ошибка оптимизации маршрутов:', error);
    progressCallback?.setStageError?.('Ошибка оптимизации: ' + message);
    // Fallback на простой алгоритм при ошибке
    return calculateSimpleRoutes(points, vehicles, settings);
  }
}

/**
 * Простой алгоритм как fallback
 */
function calculateSimpleRoutes(
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  settings: OptimizationSettings
): Route[] {
  // Фильтруем активные транспортные средства
  const activeVehicles = vehicles.filter(v => v.isActive);
  
  if (activeVehicles.length === 0 || points.length === 0) {
    return [];
  }
  
  // Разделяем точки по типам
  const depotPoints = points.filter(p => p.type === 'depot');
  const deliveryPoints = points.filter(p => p.type !== 'depot');
  
  if (depotPoints.length === 0) {
    return [];
  }
  
  const depot = depotPoints[0]; // Используем первую базу
  const routes: Route[] = [];
  
  // Простое распределение точек между машинами
  const pointsPerVehicle = Math.ceil(deliveryPoints.length / activeVehicles.length);
  
  activeVehicles.forEach((vehicle, vehicleIndex) => {
    const startIndex = vehicleIndex * pointsPerVehicle;
    const endIndex = Math.min(startIndex + pointsPerVehicle, deliveryPoints.length);
    const vehiclePoints = deliveryPoints.slice(startIndex, endIndex);
    
    if (vehiclePoints.length === 0) {
      return;
    }
    
    // Создаем маршрут: база -> точки доставки -> база
    const routePoints = [depot.id, ...vehiclePoints.map(p => p.id), depot.id];
    
    // Вычисляем расстояния между точками (моковое вычисление)
    const distances: number[] = [];
    const times: string[] = [];
    
    let totalDistance = 0;
    let currentTime = 420; // Начало в 07:00 (420 минут)
    
    for (let i = 0; i < routePoints.length - 1; i++) {
      const currentPointId = routePoints[i];
      const nextPointId = routePoints[i + 1];
      
      const currentPoint = currentPointId === depot.id 
        ? depot 
        : vehiclePoints.find(p => p.id === currentPointId)!;
      const nextPoint = nextPointId === depot.id 
        ? depot 
        : vehiclePoints.find(p => p.id === nextPointId) || depot;
      
      // Вычисляем расстояние (упрощенная формула гаверсинуса)
      const distance = calculateDistance(
        currentPoint.coordinates,
        nextPoint.coordinates
      );
      
      distances.push(distance);
      totalDistance += distance;
      
      // Вычисляем время прибытия (примерно 40 км/ч в городе)
      const travelTime = Math.round((distance / 40) * 60); // минуты
      currentTime += travelTime;
      
      // Добавляем время на погрузку/разгрузку
      if (i > 0 && i < routePoints.length - 1) {
        currentTime += settings.loadingTime;
      }
      
      const hours = Math.floor(currentTime / 60);
      const minutes = currentTime % 60;
      times.push(`${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`);
    }
    
    routes.push({
      vehicleId: vehicle.id,
      points: routePoints,
      distances,
      times,
      totalDistance: Math.round(totalDistance * 10) / 10,
      totalTime: currentTime - 420 // Общее время в минутах
    });
  });
  
  return routes;
}

/**
 * Вычисление расстояния между двумя точками по формуле гаверсинуса
 */
function calculateDistance(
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
  const distance = R * c;
  
  return distance;
}

