/**
 * Redis клиент для микросервисов Cargo Cult
 * 
 * Использование:
 * import { redisClient } from '@/shared/redis-client';
 * 
 * await redisClient.set('key', 'value', 3600); // TTL 1 час
 * const value = await redisClient.get('key');
 */

import { createClient, RedisClientType } from 'redis';

let client: RedisClientType | null = null;

/**
 * Инициализация Redis клиента
 */
export async function initRedisClient(): Promise<RedisClientType> {
  if (client && client.isOpen) {
    return client;
  }

  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  
  client = createClient({
    url: redisUrl,
    socket: {
      reconnectStrategy: (retries) => {
        if (retries > 10) {
          console.error('Redis: Превышено количество попыток переподключения');
          return new Error('Превышено количество попыток переподключения');
        }
        return Math.min(retries * 100, 3000);
      },
    },
  });

  client.on('error', (err) => {
    console.error('Redis Client Error:', err);
  });

  client.on('connect', () => {
    console.log('Redis: Подключение...');
  });

  client.on('ready', () => {
    console.log('Redis: Готов к работе');
  });

  client.on('reconnecting', () => {
    console.log('Redis: Переподключение...');
  });

  await client.connect();
  return client;
}

/**
 * Получение Redis клиента
 */
export async function getRedisClient(): Promise<RedisClientType> {
  if (!client || !client.isOpen) {
    return await initRedisClient();
  }
  return client;
}

/**
 * Закрытие соединения с Redis
 */
export async function closeRedisClient(): Promise<void> {
  if (client && client.isOpen) {
    await client.quit();
    client = null;
  }
}

/**
 * Обертка для работы с Redis кэшем
 */
export const redisCache = {
  /**
   * Получить значение по ключу
   */
  async get<T = string>(key: string): Promise<T | null> {
    try {
      const client = await getRedisClient();
      const value = await client.get(key);
      if (value === null) return null;
      return JSON.parse(value) as T;
    } catch (error) {
      console.error(`Redis get error for key ${key}:`, error);
      return null;
    }
  },

  /**
   * Установить значение с TTL (в секундах)
   */
  async set(key: string, value: any, ttl?: number): Promise<boolean> {
    try {
      const client = await getRedisClient();
      const serialized = JSON.stringify(value);
      
      if (ttl) {
        await client.setEx(key, ttl, serialized);
      } else {
        await client.set(key, serialized);
      }
      return true;
    } catch (error) {
      console.error(`Redis set error for key ${key}:`, error);
      return false;
    }
  },

  /**
   * Удалить ключ
   */
  async delete(key: string): Promise<boolean> {
    try {
      const client = await getRedisClient();
      const result = await client.del(key);
      return result > 0;
    } catch (error) {
      console.error(`Redis delete error for key ${key}:`, error);
      return false;
    }
  },

  /**
   * Удалить несколько ключей
   */
  async deleteMany(keys: string[]): Promise<number> {
    try {
      const client = await getRedisClient();
      if (keys.length === 0) return 0;
      const result = await client.del(keys);
      return result;
    } catch (error) {
      console.error('Redis deleteMany error:', error);
      return 0;
    }
  },

  /**
   * Проверить существование ключа
   */
  async exists(key: string): Promise<boolean> {
    try {
      const client = await getRedisClient();
      const result = await client.exists(key);
      return result > 0;
    } catch (error) {
      console.error(`Redis exists error for key ${key}:`, error);
      return false;
    }
  },

  /**
   * Установить TTL для ключа
   */
  async expire(key: string, seconds: number): Promise<boolean> {
    try {
      const client = await getRedisClient();
      return await client.expire(key, seconds);
    } catch (error) {
      console.error(`Redis expire error for key ${key}:`, error);
      return false;
    }
  },

  /**
   * Получить TTL ключа
   */
  async ttl(key: string): Promise<number> {
    try {
      const client = await getRedisClient();
      return await client.ttl(key);
    } catch (error) {
      console.error(`Redis ttl error for key ${key}:`, error);
      return -1;
    }
  },

  /**
   * Увеличить значение на указанное число
   */
  async increment(key: string, by: number = 1): Promise<number> {
    try {
      const client = await getRedisClient();
      return await client.incrBy(key, by);
    } catch (error) {
      console.error(`Redis increment error for key ${key}:`, error);
      return 0;
    }
  },

  /**
   * Уменьшить значение на указанное число
   */
  async decrement(key: string, by: number = 1): Promise<number> {
    try {
      const client = await getRedisClient();
      return await client.decrBy(key, by);
    } catch (error) {
      console.error(`Redis decrement error for key ${key}:`, error);
      return 0;
    }
  },

  /**
   * Получить все ключи по паттерну
   */
  async keys(pattern: string): Promise<string[]> {
    try {
      const client = await getRedisClient();
      return await client.keys(pattern);
    } catch (error) {
      console.error(`Redis keys error for pattern ${pattern}:`, error);
      return [];
    }
  },

  /**
   * Очистить все ключи (осторожно!)
   */
  async flushAll(): Promise<boolean> {
    try {
      const client = await getRedisClient();
      await client.flushAll();
      return true;
    } catch (error) {
      console.error('Redis flushAll error:', error);
      return false;
    }
  },
};

/**
 * Генерация ключа кэша для оптимизации маршрутов
 */
export function generateRouteOptimizationKey(
  pointsHash: string,
  vehiclesHash: string,
  settingsHash: string
): string {
  return `route:optimization:${pointsHash}:${vehiclesHash}:${settingsHash}`;
}

/**
 * Генерация ключа кэша для матрицы расстояний
 */
export function generateDistanceMatrixKey(pointsHash: string): string {
  return `route:distance_matrix:${pointsHash}`;
}

/**
 * Генерация ключа кэша для OSRM маршрута
 */
export function generateOSRMRouteKey(
  from: [number, number],
  to: [number, number]
): string {
  return `route:osrm:${from[0]},${from[1]}:${to[0]},${to[1]}`;
}

/**
 * Генерация ключа для rate limiting
 */
export function generateRateLimitKey(identifier: string, window: string): string {
  return `ratelimit:${identifier}:${window}`;
}

/**
 * Rate limiting через Redis
 */
export async function checkRateLimit(
  identifier: string,
  limit: number,
  windowSeconds: number = 60
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const key = generateRateLimitKey(identifier, `${windowSeconds}s`);
  const client = await getRedisClient();
  
  const current = await client.incr(key);
  
  if (current === 1) {
    await client.expire(key, windowSeconds);
  }
  
  const ttl = await client.ttl(key);
  const resetAt = Date.now() + (ttl * 1000);
  
  return {
    allowed: current <= limit,
    remaining: Math.max(0, limit - current),
    resetAt,
  };
}

// Экспорт клиента для прямого доступа (если нужно)
export { getRedisClient as redisClient };

