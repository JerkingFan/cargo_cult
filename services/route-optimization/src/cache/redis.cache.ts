import { createClient } from 'redis';
import { Route } from '../types/optimization.types';

let redisClient: ReturnType<typeof createClient> | null = null;
let redisFailedAt = 0;
const RETRY_AFTER_MS = 15_000;

const initRedis = async (): Promise<ReturnType<typeof createClient> | null> => {
  if (redisClient && redisClient.isOpen) return redisClient;
  if (redisFailedAt && Date.now() - redisFailedAt < RETRY_AFTER_MS) return null;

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
        reconnectStrategy: (retries) => (retries > 15 ? new Error('Max retries') : Math.min(retries * 200, 3000)),
      },
    });
    redisClient.on('error', (err) => {
      console.error('Redis Client Error:', err);
      redisFailedAt = Date.now();
    });
    await redisClient.connect();
    redisFailedAt = 0;
    return redisClient;
  } catch (err) {
    console.error('Redis connect error:', err);
    redisFailedAt = Date.now();
    redisClient = null;
    return null;
  }
};

/**
 * Генерация ключа кэша для оптимизации
 */
export function generateCacheKey(
  pointsHash: string,
  vehiclesHash: string,
  settingsHash: string
): string {
  return `route:optimization:${pointsHash}:${vehiclesHash}:${settingsHash}`;
}

/**
 * Получить результат из кэша
 */
export async function getCachedRoutes(cacheKey: string): Promise<Route[] | null> {
  try {
    const client = await initRedis();
    if (!client) return null;
    const cached = await client.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as Route[];
    }
    return null;
  } catch (error) {
    console.error('Redis get error:', error);
    return null;
  }
}

/**
 * Сохранить результат в кэш
 */
export async function setCachedRoutes(
  cacheKey: string,
  routes: Route[],
  ttl: number = 3600
): Promise<boolean> {
  try {
    const client = await initRedis();
    if (!client) return false;
    await client.setEx(cacheKey, ttl, JSON.stringify(routes));
    return true;
  } catch (error) {
    console.error('Redis set error:', error);
    return false;
  }
}

/**
 * Сохранить статус задачи оптимизации
 */
export async function setOptimizationStatus(
  requestId: string,
  status: 'pending' | 'processing' | 'completed' | 'error',
  result?: Route[],
  error?: string
): Promise<void> {
  try {
    const client = await initRedis();
    if (!client) return;
    const key = `optimization:status:${requestId}`;
    const data = {
      status,
      result,
      error,
      timestamp: new Date().toISOString(),
    };
    await client.setEx(key, 3600, JSON.stringify(data)); // TTL 1 час
  } catch (error) {
    console.error('Redis setOptimizationStatus error:', error);
  }
}

/**
 * Получить статус задачи оптимизации
 */
export async function getOptimizationStatus(requestId: string): Promise<{
  status: 'pending' | 'processing' | 'completed' | 'error';
  result?: Route[];
  error?: string;
  timestamp: string;
} | null> {
  try {
    const client = await initRedis();
    if (!client) return null;
    const key = `optimization:status:${requestId}`;
    const cached = await client.get(key);
    if (cached) {
      return JSON.parse(cached);
    }
    return null;
  } catch (error) {
    console.error('Redis getOptimizationStatus error:', error);
    return null;
  }
}

