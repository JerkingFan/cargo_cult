import axios, { AxiosInstance } from 'axios';
import { getOSRMConfig } from '../config/osrm.config';
import {
  getCachedRoute,
  setCachedRoute,
  generateRouteCacheKey,
  generateRouteThroughPointsCacheKey,
} from './cache.service';
import { logger } from '../utils/logger';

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
 * Создание axios клиента для OSRM
 */
function createOSRMClient(baseURL: string, timeout: number): AxiosInstance {
  return axios.create({
    baseURL,
    timeout,
    headers: {
      'Accept': 'application/json',
    },
  });
}

/**
 * Получение маршрута между двумя точками
 */
export async function getRouteBetweenPoints(
  from: [number, number], // [lat, lng]
  to: [number, number] // [lat, lng]
): Promise<{
  coordinates: [number, number][]; // [lat, lng]
  distance: number; // в км
  duration: number; // в секундах
}> {
  const config = getOSRMConfig();
  
  // Проверка кэша
  if (config.cacheEnabled) {
    const cacheKey = generateRouteCacheKey(from, to);
    const cached = await getCachedRoute(cacheKey);
    if (cached) {
      logger.info('Using cached route');
      return cached;
    }
  }

  const [lat1, lng1] = from;
  const [lat2, lng2] = to;

  // Пробуем каждый OSRM сервер
  for (const server of config.servers) {
    for (let attempt = 0; attempt < config.retries; attempt++) {
      try {
        const client = createOSRMClient(server, config.timeout);
        const url = `/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson`;

        logger.info(`OSRM request to ${server} (attempt ${attempt + 1}/${config.retries})`);

        const response = await client.get<OSRMRouteResponse>(url);

        if (response.data.code !== 'Ok' || !response.data.routes || response.data.routes.length === 0) {
          if (attempt < config.retries - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
            continue;
          }
          break;
        }

        const route = response.data.routes[0];

        // Конвертация координат из [lng, lat] в [lat, lng]
        const coordinates: [number, number][] = route.geometry.coordinates.map(
          ([lng, lat]) => [lat, lng] as [number, number]
        );

        const result = {
          coordinates,
          distance: route.distance / 1000, // конвертация в км
          duration: route.duration, // в секундах
        };

        // Сохранение в кэш
        if (config.cacheEnabled) {
          const cacheKey = generateRouteCacheKey(from, to);
          await setCachedRoute(cacheKey, result, config.cacheTTL);
        }

        logger.info(`Route calculated successfully from ${server}`);
        return result;
      } catch (error: any) {
        const isConnectionError =
          error.code === 'ECONNREFUSED' ||
          error.code === 'ETIMEDOUT' ||
          error.message?.includes('timeout') ||
          error.message?.includes('Network Error');

        if (isConnectionError && attempt < config.retries - 1) {
          logger.warn(`OSRM ${server} connection error, retrying...`);
          await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
          continue;
        }

        logger.error(`OSRM ${server} error:`, error.message);
      }
    }
  }

  // Fallback: вычисление прямого расстояния
  logger.warn('All OSRM servers failed, using straight distance fallback');
  const fallbackDistance = calculateStraightDistance(from, to);
  const fallbackDuration = Math.ceil((fallbackDistance / 40) * 3600); // ~40 км/ч

  return {
    coordinates: [from, to],
    distance: fallbackDistance,
    duration: fallbackDuration,
  };
}

/**
 * Получение маршрута через несколько точек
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

  const config = getOSRMConfig();

  // Проверка кэша
  if (config.cacheEnabled) {
    const cacheKey = generateRouteThroughPointsCacheKey(points);
    const cached = await getCachedRoute(cacheKey);
    if (cached) {
      logger.info('Using cached route through points');
      return cached;
    }
  }

  // Формируем строку координат для OSRM (lng,lat;lng,lat;...)
  const coordsString = points.map(([lat, lng]) => `${lng},${lat}`).join(';');

  // Пробуем каждый OSRM сервер
  for (const server of config.servers) {
    for (let attempt = 0; attempt < config.retries; attempt++) {
      try {
        const client = createOSRMClient(server, config.timeout);
        const url = `/route/v1/driving/${coordsString}?overview=full&geometries=geojson`;

        logger.info(`OSRM request to ${server} for ${points.length} points (attempt ${attempt + 1}/${config.retries})`);

        const response = await client.get<OSRMRouteResponse>(url);

        if (response.data.code !== 'Ok' || !response.data.routes || response.data.routes.length === 0) {
          if (attempt < config.retries - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
            continue;
          }
          break;
        }

        const route = response.data.routes[0];

        // Конвертация координат
        const coordinates: [number, number][] = route.geometry.coordinates.map(
          ([lng, lat]) => [lat, lng] as [number, number]
        );

        // Расчет расстояний и времен для каждого сегмента
        const totalDistance = route.distance / 1000; // км
        const totalDuration = route.duration; // секунды
        const segmentCount = points.length - 1;

        const distances: number[] = [];
        const durations: number[] = [];

        for (let i = 0; i < segmentCount; i++) {
          const segmentDist = calculateStraightDistance(points[i], points[i + 1]);
          distances.push(segmentDist);
          const segmentDuration = Math.round((segmentDist / totalDistance) * totalDuration);
          durations.push(segmentDuration);
        }

        const result = {
          coordinates,
          distances,
          durations,
        };

        // Сохранение в кэш
        if (config.cacheEnabled) {
          const cacheKey = generateRouteThroughPointsCacheKey(points);
          await setCachedRoute(cacheKey, result, config.cacheTTL);
        }

        logger.info(`Route through ${points.length} points calculated successfully from ${server}`);
        return result;
      } catch (error: any) {
        const isConnectionError =
          error.code === 'ECONNREFUSED' ||
          error.code === 'ETIMEDOUT' ||
          error.message?.includes('timeout') ||
          error.message?.includes('Network Error');

        if (isConnectionError && attempt < config.retries - 1) {
          logger.warn(`OSRM ${server} connection error, retrying...`);
          await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
          continue;
        }

        logger.error(`OSRM ${server} error:`, error.message);
      }
    }
  }

  // Fallback: вычисление прямых расстояний
  logger.warn('All OSRM servers failed, using straight distance fallback');
  const distances: number[] = [];
  const durations: number[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const distance = calculateStraightDistance(points[i], points[i + 1]);
    distances.push(distance);
    durations.push(Math.ceil((distance / 40) * 3600)); // ~40 км/ч
  }

  return {
    coordinates: points,
    distances,
    durations,
  };
}

/**
 * Вычисление прямого расстояния (Haversine формула)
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

