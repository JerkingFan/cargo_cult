import { createClient } from 'redis';
import { Vehicle } from '../types/vehicles.types';

let redisClient: ReturnType<typeof createClient> | null = null;

let redisConnectionFailed = false;
let lastConnectAttempt = 0;
const RETRY_AFTER_MS = 30_000;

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
 * Получить все транспортные средства из кэша
 */
export async function getCachedVehicles(): Promise<Vehicle[] | null> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return null;
    const cached = await client.get('vehicles:all');
    if (cached) {
      return JSON.parse(cached) as Vehicle[];
    }
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * Сохранить все транспортные средства в кэш
 */
export async function setCachedVehicles(vehicles: Vehicle[]): Promise<void> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return;
    await client.setEx('vehicles:all', CACHE_TTL, JSON.stringify(vehicles));
  } catch (error) {
    // Тихая обработка ошибок
  }
}

/**
 * Получить транспортное средство по ID из кэша
 */
export async function getCachedVehicle(id: string): Promise<Vehicle | null> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return null;
    const cached = await client.get(`vehicles:${id}`);
    if (cached) {
      return JSON.parse(cached) as Vehicle;
    }
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * Сохранить транспортное средство в кэш
 */
export async function setCachedVehicle(vehicle: Vehicle): Promise<void> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return;
    await client.setEx(`vehicles:${vehicle.id}`, CACHE_TTL, JSON.stringify(vehicle));
  } catch (error) {
    // Тихая обработка ошибок
  }
}

/**
 * Удалить транспортное средство из кэша
 */
export async function deleteCachedVehicle(id: string): Promise<void> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return;
    await client.del(`vehicles:${id}`);
    await client.del('vehicles:all');
  } catch (error) {
    // Тихая обработка ошибок
  }
}

/**
 * Инвалидировать кэш всех транспортных средств
 */
export async function invalidateVehiclesCache(): Promise<void> {
  try {
    const client = await initRedis();
    if (!client || !client.isOpen) return;
    await client.del('vehicles:all');
  } catch (error) {
    // Тихая обработка ошибок
  }
}

