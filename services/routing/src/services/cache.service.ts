import { createClient } from 'redis';

let redisClient: ReturnType<typeof createClient> | null = null;

const initRedis = async () => {
  if (redisClient) return redisClient;
  
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  redisClient = createClient({ url: redisUrl });
  
  redisClient.on('error', (err) => console.error('Redis Client Error:', err));
  await redisClient.connect();
  return redisClient;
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
    await client.setEx(cacheKey, ttl, JSON.stringify(route));
  } catch (error) {
    console.error('Redis setCachedRoute error:', error);
  }
}

