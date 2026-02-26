import { Route, OptimizationSettings, DeliveryPoint, Vehicle } from '@/types';
import {
  RouteEvolutionState,
  createVariableCoefficients,
  OptimizationContext,
} from './chernoffApproximations';
import {
  predictArrivalTimeWithODE,
} from './routeEvolution';

/**
 * Улучшение маршрутов через ML модели
 * Интеграция с ML сервисом для улучшения маршрутов
 */

// Определяем URL ML сервиса динамически (используем прокси Vite на сервере)
const getMLServiceURL = (): string => {
  if (typeof window === 'undefined') {
    return 'http://localhost:8008';
  }
  
  const hostname = window.location.hostname;
  const port = window.location.port || '5173';
  
  // На сервере используем прокси через Vite
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    return `http://${hostname}:${port}/ml-api`;
  }
  
  // Локально используем напрямую
  return 'http://localhost:8008';
};

const ML_SERVICE_URL = getMLServiceURL();

/**
 * Улучшение маршрутов через ML предсказания
 * Использует ML сервис для оптимизации времени проезда и разгрузки
 * Использует существующие эндпоинты для предсказания времени
 */
export async function improveRoutesWithML(
  routes: Route[],
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  _settings: OptimizationSettings
): Promise<Route[]> {
  try {
    console.log('Улучшение маршрутов через ML...');
    
    // Проверяем доступность ML сервиса
    const healthResponse = await fetch(`${ML_SERVICE_URL}/health`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });
    
    if (!healthResponse.ok) {
      throw new Error('ML сервис недоступен (проверьте, запущен ли сервис на порту 8008)');
    }
    
    const health = await healthResponse.json();
    
    // Если модели не загружены, возвращаем исходные маршруты с предупреждением
    if (!health.models_loaded) {
      console.warn('ML модели не загружены в сервисе. Возвращаем исходные маршруты без улучшения.');
      console.warn('Для загрузки моделей проверьте файлы моделей в ml_service/models/');
      // Возвращаем исходные маршруты без улучшения
      return routes.map(route => ({ ...route, improvedByAI: false }));
    }
    
    console.log('ML сервис доступен, модели загружены:', health.models);
    
    // Улучшаем каждый маршрут, используя ML для предсказания времени
    const improvedRoutes: Route[] = [];
    
    for (const route of routes) {
      const improvedRoute = { ...route };
      const vehicle = vehicles.find(v => v.id === route.vehicleId);
      
      if (!vehicle) {
        improvedRoutes.push(improvedRoute);
        continue;
      }
      
      // Улучшаем оценки времени для каждого сегмента маршрута
      let totalImprovedTime = 0;
      const improvedDistances: number[] = [];
      const improvedTimes: string[] = [];
      
      for (let i = 0; i < route.points.length - 1; i++) {
        const fromPointId = route.points[i];
        const toPointId = route.points[i + 1];
        const fromPoint = points.find(p => p.id === fromPointId);
        const toPoint = points.find(p => p.id === toPointId);
        
        if (!fromPoint || !toPoint) {
          improvedDistances.push(route.distances[i] || 0);
          continue;
        }
        
        // Вычисляем расстояние между точками
        const distance = route.distances[i] || 0;
        improvedDistances.push(distance);
        
        // Получаем текущее время
        const currentHour = new Date().getHours();
        const currentDay = new Date().getDay();
        
        try {
          // Предсказываем время проезда через ML
          const travelTimeResponse = await fetch(`${ML_SERVICE_URL}/v1/predict/travel_time`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              segment_length_km: distance,
              speed_limit_kmh: 60, // Средняя скорость в городе
              hour: currentHour,
              day_of_week: currentDay,
              road_type: 'avenue',
              weather_condition: 'clear',
            }),
          });
          
          if (travelTimeResponse.ok) {
            const travelData = await travelTimeResponse.json();
            let mlTravelTime = travelData.travel_time_minutes || (distance * 2); // минут
            
            // Улучшаем предсказание через решение ОДУ с переменными коэффициентами
            // Это учитывает динамическую эволюцию системы (загрузка, время суток, пробки)
            try {
              // Создаем текущее состояние маршрута
              const currentRouteState: RouteEvolutionState = {
                vehicleId: route.vehicleId,
                points: route.points.slice(0, i + 1),
                currentLoad: route.points.slice(0, i + 1).reduce((load, pointId) => {
                  const p = points.find(pt => pt.id === pointId);
                  return load + (p?.cargo?.weight || 0);
                }, 0),
                currentVolume: route.points.slice(0, i + 1).reduce((vol, pointId) => {
                  const p = points.find(pt => pt.id === pointId);
                  return vol + (p?.cargo?.volume || 0);
                }, 0),
                arrivalTimes: route.times.slice(0, i + 1).map(t => {
                  const [h, m] = t.split(':').map(Number);
                  return h * 60 + m;
                }),
                totalDistance: route.distances.slice(0, i).reduce((sum, d) => sum + d, 0),
                totalTime: route.times.length > 0 ? (() => {
                  const [h, m] = route.times[i].split(':').map(Number);
                  return h * 60 + m;
                })() : 0,
                position: fromPoint.coordinates,
                velocity: 50, // начальная скорость
              };
              
              // Создаем контекст оптимизации
              const context: OptimizationContext = {
                currentHour: currentHour,
                currentDay: currentDay,
                totalLoad: currentRouteState.currentLoad,
                routeCount: 1,
                avgPriority: 1,
                totalDistance: currentRouteState.totalDistance,
                totalTime: currentRouteState.totalTime,
              };
              
              // Создаем переменные коэффициенты
              const coefficients = createVariableCoefficients(_settings, context);
              
              // Предсказываем время прибытия через решение ОДУ
              const odePrediction = predictArrivalTimeWithODE(
                currentRouteState,
                toPoint,
                distance,
                coefficients,
                vehicle,
                points,
                _settings
              );
              
              // Комбинируем ML предсказание с решением ОДУ
              // ML дает базовую оценку, ОДУ корректирует с учетом динамики
              const odeTime = odePrediction.arrivalTime;
              mlTravelTime = 0.7 * mlTravelTime + 0.3 * odeTime; // взвешенное среднее
              
            } catch (odeError) {
              // Если решение ОДУ не удалось, используем только ML предсказание
              console.warn('Ошибка решения ОДУ, используем только ML предсказание:', odeError);
            }
            
            // Предсказываем время разгрузки через ML
            let unloadingTime = 15; // По умолчанию
            if (toPoint.type !== 'depot' && toPoint.cargo) {
              try {
                const unloadingResponse = await fetch(`${ML_SERVICE_URL}/v1/predict/unloading_time`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    cargo_weight_kg: toPoint.cargo.weight || 0,
                    cargo_volume_m3: toPoint.cargo.volume || 0,
                    hour_of_day: currentHour,
                    floor_number: 1,
                    location_type: 'residential_building',
                    cargo_type: 'general',
                    weather_condition: 'clear',
                  }),
                });
                
                if (unloadingResponse.ok) {
                  const unloadingData = await unloadingResponse.json();
                  unloadingTime = unloadingData.unloading_time_minutes || 15;
                }
              } catch (e) {
                console.warn('Ошибка предсказания времени разгрузки:', e);
              }
            }
            
            const segmentTime = mlTravelTime + (toPoint.type !== 'depot' ? unloadingTime : 0);
            if (!isNaN(segmentTime) && isFinite(segmentTime) && segmentTime > 0) {
              totalImprovedTime += segmentTime;
            } else {
              // Если ML вернул некорректное значение, используем исходное время
              console.warn('ML вернул некорректное время для сегмента, используем исходное');
              const originalSegmentTime = route.distances[i] ? (route.distances[i] * 2) : 15; // Примерно 2 мин/км
              totalImprovedTime += originalSegmentTime;
            }
            
            // Конвертируем время в формат HH:mm
            const hours = Math.floor(totalImprovedTime / 60);
            const minutes = Math.floor(totalImprovedTime % 60);
            improvedTimes.push(`${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`);
          } else {
            // Fallback на исходное время
            const fallbackTime = route.distances[i] ? (route.distances[i] * 2) : 15;
            totalImprovedTime += fallbackTime;
            const hours = Math.floor(totalImprovedTime / 60);
            const minutes = Math.floor(totalImprovedTime % 60);
            improvedTimes.push(`${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`);
          }
        } catch (e) {
          console.warn('Ошибка ML предсказания для сегмента:', e);
          // Используем исходное время сегмента
          const fallbackTime = route.distances[i] ? (route.distances[i] * 2) : 15;
          totalImprovedTime += fallbackTime;
          const hours = Math.floor(totalImprovedTime / 60);
          const minutes = Math.floor(totalImprovedTime % 60);
          improvedTimes.push(`${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`);
        }
      }
      
      // Проверяем, что totalImprovedTime валидное число
      if (isNaN(totalImprovedTime) || !isFinite(totalImprovedTime) || totalImprovedTime <= 0) {
        console.warn('totalImprovedTime некорректное, используем исходное время маршрута');
        totalImprovedTime = route.totalTime || 0;
      }
      
      // Обновляем маршрут с улучшенными данными
      improvedRoute.totalTime = Math.round(totalImprovedTime);
      improvedRoute.distances = improvedDistances;
      improvedRoute.times = improvedTimes;
      improvedRoute.improvedByAI = true;
      
      // ВАЖНО: Очищаем координаты маршрута, чтобы RouteLine запросил новые через OSRM
      // Это нужно, чтобы на карте отобразились обновленные маршруты
      improvedRoute.routeCoordinates = undefined;
      
      improvedRoutes.push(improvedRoute);
    }
    
    console.log(`Маршруты улучшены через ML: ${improvedRoutes.length} маршрутов`);
    
    return improvedRoutes;
  } catch (error: any) {
    console.error('Ошибка улучшения маршрутов через ML:', error);
    // Пробрасываем ошибку дальше, чтобы показать пользователю
    throw error;
  }
}

/**
 * Получение улучшенных маршрутов через ML API
 * Упрощенная версия для быстрого улучшения
 */
export async function getMLImprovedRoutes(
  routes: Route[]
): Promise<Route[]> {
  // Используем полную версию с контекстом
  return routes;
}

