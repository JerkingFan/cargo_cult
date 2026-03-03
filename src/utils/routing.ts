/**
 * Получение маршрута через дороги с использованием OSRM API
 * OSRM (Open Source Routing Machine) - бесплатный сервис для прокладки маршрутов по дорогам
 */

interface OSRMRouteResponse {
  code: string;
  routes: Array<{
    geometry: {
      coordinates: [number, number][]; // [lng, lat]
    };
    distance: number; // в метрах
    duration: number; // в секундах
  }>;
}

/**
 * Список OSRM серверов для попытки запроса (с fallback)
 * Локальный сервер имеет приоритет для надежности
 */
/**
 * Определяем, на каком хосте работает приложение
 * Используем прокси Vite для локального OSRM (работает и на localhost, и на сервере)
 */
/**
 * Получаем список OSRM серверов с правильным порядком приоритета
 * Локальный сервер всегда первый (через прокси на сервере)
 */
const getOSRMServers = (): string[] => {
  const servers: string[] = [];
  
  // Проверяем, доступен ли window (для SSR)
  if (typeof window === 'undefined') {
    return ['https://router.project-osrm.org'];
  }
  
  const hostname = window.location.hostname;
  const port = window.location.port || '5173';
  
  // ВСЕГДА сначала пробуем локальный OSRM (приоритет)
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    // Локальная разработка - используем localhost напрямую
    servers.push('http://localhost:5001');
  } else {
    // На сервере - используем прокси через Vite
    // Прокси /osrm-local -> localhost:5001 на сервере
    // Также пробуем напрямую localhost:5001 (если доступен из браузера)
    servers.push(`http://${hostname}:${port}/osrm-local`);
    // Пробуем также напрямую, если сервер доступен извне
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      servers.push(`http://${hostname}:5001`);
    }
  }
  
  // Fallback на публичный сервер (только если локальный не работает)
  servers.push('https://router.project-osrm.org');
  
  // Убираем дубликаты
  const uniqueServers = Array.from(new Set(servers));
  
  console.log('OSRM серверы (в порядке приоритета):', uniqueServers);
  return uniqueServers;
};

// Вычисляем серверы динамически при каждом вызове (на случай изменения hostname)
const getOSRMServersList = (): string[] => getOSRMServers();


/**
 * Получение маршрута между двумя точками через Routing Service
 */
export async function getRouteBetweenPoints(
  from: [number, number], // [lat, lng]
  to: [number, number] // [lat, lng]
): Promise<{
  coordinates: [number, number][]; // [lat, lng]
  distance: number; // в км
  duration: number; // в секундах
}> {
  try {
    const { post, LONG_REQUEST_TIMEOUT_MS } = await import('@/lib/api-client');
    const response = await post<{
      coordinates: [number, number][];
      distance: number;
      duration: number;
    }>(
      '/api/routes/calculate',
      { from, to },
      { timeoutMs: LONG_REQUEST_TIMEOUT_MS }
    );
    return response;
  } catch (error) {
    console.error('Error getting route from Routing Service:', error);
    // Fallback на прямое расстояние
    return {
      coordinates: [from, to],
      distance: calculateStraightDistance(from, to),
      duration: Math.ceil((calculateStraightDistance(from, to) / 40) * 3600),
    };
  }
}

/**
 * Старая функция (deprecated) - используйте getRouteBetweenPoints
 * @deprecated Используйте Routing Service через API Gateway
 */
export async function getRouteBetweenPointsOld(
  from: [number, number], // [lat, lng]
  to: [number, number] // [lat, lng]
): Promise<{
  coordinates: [number, number][]; // [lat, lng]
  distance: number; // в км
  duration: number; // в секундах
}> {
  const [lat1, lng1] = from;
  const [lat2, lng2] = to;

  // Получаем список серверов динамически
  const servers = getOSRMServersList();
  
  // Пробуем каждый OSRM сервер по очереди с повторными попытками
  for (const server of servers) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const url = `${server}/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson`;
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        
        const response = await fetch(url, { 
          signal: controller.signal,
          headers: { 'Accept': 'application/json' }
        });
        clearTimeout(timeoutId);
      
        if (!response.ok) {
          if (attempt < 1) continue;
          break;
        }

        const data: OSRMRouteResponse = await response.json();

        if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
          if (attempt < 1) continue;
          break;
        }

        const route = data.routes[0];
        
        const coordinates: [number, number][] = route.geometry.coordinates.map(
          ([lng, lat]) => [lat, lng] as [number, number]
        );

        return {
          coordinates,
          distance: route.distance / 1000,
          duration: route.duration,
        };
      } catch (error: any) {
        if (attempt >= 1) continue;
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }
  }

  throw new Error('Не удалось получить маршрут по дорогам: все OSRM серверы недоступны');
}

/**
 * Получение маршрута через несколько точек через Routing Service
 */
export async function getRouteThroughPoints(
  points: [number, number][] // [lat, lng][]
): Promise<{
  coordinates: [number, number][];
  distances: number[]; // расстояние между каждой парой точек в км
  durations: number[]; // длительность между каждой парой точек в секундах
}> {
  if (points.length < 2) {
    return { coordinates: points, distances: [], durations: [] };
  }

  try {
    const { post } = await import('@/lib/api-client');
    const response = await post<{
      coordinates: [number, number][];
      distances: number[];
      durations: number[];
    }>('/api/routes/calculate', {
      points,
    });
    return response;
  } catch (error) {
    console.error('Error getting route through points from Routing Service:', error);
    // Fallback на прямое расстояние
    const coordinates = points;
    const distances: number[] = [];
    const durations: number[] = [];
    
    for (let i = 0; i < points.length - 1; i++) {
      const dist = calculateStraightDistance(points[i], points[i + 1]);
      distances.push(dist);
      durations.push(Math.ceil((dist / 40) * 3600)); // ~40 км/ч
    }
    
    return { coordinates, distances, durations };
  }
}

/**
 * Вычисление прямого расстояния (fallback)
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
 * Оценка времени движения (fallback, ~40 км/ч в городе)
 * Не используется, оставлено для возможного будущего использования
 * @deprecated Не используется в текущей версии
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any, @typescript-eslint/ban-ts-comment
// @ts-ignore
function _calculateEstimatedDuration(_distanceKm: number): any {
  const avgSpeedKmh = 40;
  return Math.round((_distanceKm / avgSpeedKmh) * 3600); // секунды
}

