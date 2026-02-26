import { createClient } from 'redis';
import { DeliveryPoint } from '../types/delivery-points.types';

let redisClient: ReturnType<typeof createClient> | null = null;

// Флаг для отслеживания неудачных попыток подключения
let redisConnectionFailed = false;

const initRedis = async () => {
  // Если уже была неудачная попытка, не пытаемся снова
  if (redisConnectionFailed) return null;
  
  if (redisClient && redisClient.isOpen) return redisClient;
  
  try {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    if (redisClient) {
      try {
        await redisClient.quit();
      } catch (e) {
        // Игнорируем ошибки при закрытии
      }
    }
    redisClient = createClient({ 
      url: redisUrl,
      socket: {
        reconnectStrategy: false, // Отключаем автоматическое переподключение
        connectTimeout: 2000, // 2 секунды таймаут (быстрее отказ)
      }
    });
    
    redisClient.on('error', (err) => {
      // Тихая обработка ошибок
      redisConnectionFailed = true;
    });
    
    await Promise.race([
      redisClient.connect(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Connection timeout')), 2000))
    ]);
    
    redisConnectionFailed = false;
    return redisClient;
  } catch (error: any) {
    // При первой неудаче помечаем, что Redis недоступен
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

