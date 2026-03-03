import { createClient } from 'redis';
import { DeliveryPoint } from '../types/delivery-points.types';

let redisClient: ReturnType<typeof createClient> | null = null;

let redisConnectionFailed = false;
let lastConnectAttempt = 0;
const RETRY_AFTER_MS = 30_000; // Повторная попытка через 30 сек после сбоя

const initRedis = async () => {
  if (redisClient && redisClient.isOpen) return redisClient;
  if (redisConnectionFailed && Date.now() - lastConnectAttempt < RETRY_AFTER_MS) return null;

  lastConnectAttempt = Date.now();
  try {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    if (redisClient) {
      try {
        await redisClient.quit();
      } catch {
        // ignore
      }
      redisClient = null;
    }
    redisClient = createClient({
      url: redisUrl,
      socket: {
        reconnectStrategy: (retries) => (retries > 20 ? new Error('Max retries') : Math.min(retries * 200, 3000)),
        connectTimeout: 2000,
      },
    });
    redisClient.on('error', () => {
      redisConnectionFailed = true;
    });
    redisClient.on('ready', () => {
      redisConnectionFailed = false;
    });
    await Promise.race([
      redisClient.connect(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Connection timeout')), 2000)),
    ]);
    redisConnectionFailed = false;
    return redisClient;
  } catch {
    redisConnectionFailed = true;
    redisClient = null;
    return null;
  }
};

const CACHE_TTL = 3600; // 1 час

/**
 * Получить все точки из кэша
 */
export async function getCachedPoints(): Promise<DeliveryPoint[] | null> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return null;
    const cached = await client.get('delivery-points:all');
    if (cached) {
      return JSON.parse(cached) as DeliveryPoint[];
    }
    return null;
  } catch (error) {
    // Тихая обработка ошибок - кэш не критичен
    return null;
  }
}

/**
 * Сохранить все точки в кэш
 */
export async function setCachedPoints(points: DeliveryPoint[]): Promise<void> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return;
    await client.setEx('delivery-points:all', CACHE_TTL, JSON.stringify(points));
  } catch (error) {
    // Тихая обработка ошибок - кэш не критичен
  }
}

/**
 * Получить точку по ID из кэша
 */
export async function getCachedPoint(id: string): Promise<DeliveryPoint | null> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return null;
    const cached = await client.get(`delivery-points:${id}`);
    if (cached) {
      return JSON.parse(cached) as DeliveryPoint;
    }
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * Сохранить точку в кэш
 */
export async function setCachedPoint(point: DeliveryPoint): Promise<void> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return;
    await client.setEx(`delivery-points:${point.id}`, CACHE_TTL, JSON.stringify(point));
  } catch (error) {
    // Тихая обработка ошибок
  }
}

/**
 * Удалить точку из кэша
 */
export async function deleteCachedPoint(id: string): Promise<void> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return;
    await client.del(`delivery-points:${id}`);
    await client.del('delivery-points:all');
  } catch (error) {
    // Тихая обработка ошибок
  }
}

/**
 * Инвалидировать кэш всех точек
 */
export async function invalidatePointsCache(): Promise<void> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return;
    await client.del('delivery-points:all');
  } catch (error) {
    // Тихая обработка ошибок
  }
}

