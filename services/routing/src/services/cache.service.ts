import { createClient } from 'redis';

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
 * Генерация ключа кэша для маршрута
 */
export function generateRouteCacheKey(
  from: [number, number],
  to: [number, number]
): string {
  // Используем координаты с округлением для группировки похожих маршрутов
  const lat1 = Math.round(from[0] * 1000) / 1000;
  const lng1 = Math.round(from[1] * 1000) / 1000;
  const lat2 = Math.round(to[0] * 1000) / 1000;
  const lng2 = Math.round(to[1] * 1000) / 1000;
  
  return `route:osrm:${lat1},${lng1}:${lat2},${lng2}`;
}

/**
 * Генерация ключа кэша для маршрута через несколько точек
 */
export function generateRouteThroughPointsCacheKey(
  points: [number, number][]
): string {
  const coords = points
    .map(([lat, lng]) => `${Math.round(lat * 1000) / 1000},${Math.round(lng * 1000) / 1000}`)
    .join(';');
  
  return `route:osrm:through:${Buffer.from(coords).toString('base64').substring(0, 64)}`;
}

/**
 * Получить маршрут из кэша
 */
export async function getCachedRoute(cacheKey: string): Promise<any | null> {
  try {
    const client = await initRedis();
    if (!client) return null;
    const cached = await client.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }
    return null;
  } catch (error) {
    console.error('Redis getCachedRoute error:', error);
    return null;
  }
}

/**
 * Сохранить маршрут в кэш
 */
export async function setCachedRoute(
  cacheKey: string,
  route: any,
  ttl: number = 86400
): Promise<void> {
  try {
    const client = await initRedis();
    if (!client) return;
    await client.setEx(cacheKey, ttl, JSON.stringify(route));
  } catch (error) {
    console.error('Redis setCachedRoute error:', error);
  }
}

