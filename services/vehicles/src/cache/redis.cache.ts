import { createClient } from 'redis';
import { Vehicle } from '../types/vehicles.types';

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
        connectTimeout: 2000, // 2 секунды таймаут
      }
    });
    
    redisClient.on('error', (err) => {
      redisConnectionFailed = true;
    });
    
    await Promise.race([
      redisClient.connect(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Connection timeout')), 2000))
    ]);
    
    redisConnectionFailed = false;
    return redisClient;
  } catch (error: any) {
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

