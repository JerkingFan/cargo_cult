/**
 * Redis клиент для микросервисов Cargo Cult (JavaScript версия)
 * 
 * Использование:
 * const { redisCache } = require('./shared/redis-client');
 * 
 * await redisCache.set('key', 'value', 3600); // TTL 1 час
 * const value = await redisCache.get('key');
 */

const { createClient } = require('redis');

let client = null;

/**
 * Инициализация Redis клиента
 */
async function initRedisClient() {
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
async function getRedisClient() {
  if (!client || !client.isOpen) {
    return await initRedisClient();
  }
  return client;
}

/**
 * Закрытие соединения с Redis
 */
async function closeRedisClient() {
  if (client && client.isOpen) {
    await client.quit();
    client = null;
  }
}

/**
 * Обертка для работы с Redis кэшем
 */
const redisCache = {
  /**
   * Получить значение по ключу
   */
  async get(key) {
    try {
      const client = await getRedisClient();
      const value = await client.get(key);
      if (value === null) return null;
      return JSON.parse(value);
    } catch (error) {
      console.error(`Redis get error for key ${key}:`, error);
      return null;
    }
  },

  /**
   * Установить значение с TTL (в секундах)
   */
  async set(key, value, ttl) {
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
  async delete(key) {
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
  async deleteMany(keys) {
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
  async exists(key) {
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
  async expire(key, seconds) {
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
  async ttl(key) {
    try {
      const client = await getRedisClient();
      return await client.ttl(key);
    } catch (error) {
      console.error(`Redis ttl error for key ${key}:`, error);
      return -1;
    }
  },
};

module.exports = {
  initRedisClient,
  getRedisClient,
  closeRedisClient,
  redisCache,
};

