import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';
import { createClient } from 'redis';

// Redis клиент для rate limiting
let redisClient: ReturnType<typeof createClient> | null = null;

const initRedis = async () => {
  if (redisClient && redisClient.isOpen) return redisClient;
  
  try {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    if (redisClient) {
      await redisClient.quit();
    }
    redisClient = createClient({ url: redisUrl });
    
    redisClient.on('error', (err) => {
      console.error('Redis Client Error:', err);
      // Не прерываем работу приложения при ошибках Redis
    });
    
    await redisClient.connect();
    return redisClient;
  } catch (error) {
    console.error('Failed to connect to Redis:', error);
    // Возвращаем null, чтобы rate limiting работал в fallback режиме
    return null;
  }
};

const checkRateLimit = async (
  identifier: string,
  limit: number,
  windowSeconds: number = 60
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> => {
  const client = await initRedis();
  
  // Если Redis недоступен, разрешаем все запросы (fallback)
  if (!client || !client.isOpen) {
    return {
      allowed: true,
      remaining: limit,
      resetAt: Date.now() + (windowSeconds * 1000),
    };
  }
  
  const key = `ratelimit:${identifier}:${windowSeconds}s`;
  
  try {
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
  } catch (error) {
    // При ошибке Redis разрешаем запрос
    console.error('Rate limit check error:', error);
    return {
      allowed: true,
      remaining: limit,
      resetAt: Date.now() + (windowSeconds * 1000),
    };
  }
};

/**
 * Rate limiting через Redis
 */
export const redisRateLimit = async (req: Request, res: Response, next: Function) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
  const identifier = Array.isArray(ip) ? ip[0] : ip;
  const limit = 100; // 100 запросов
  const windowSeconds = 60; // в минуту

  try {
    const result = await checkRateLimit(identifier, limit, windowSeconds);

    res.setHeader('X-RateLimit-Limit', limit.toString());
    res.setHeader('X-RateLimit-Remaining', result.remaining.toString());
    res.setHeader('X-RateLimit-Reset', new Date(result.resetAt).toISOString());

    if (!result.allowed) {
      return res.status(429).json({
        error: 'Too Many Requests',
        message: `Rate limit exceeded. Try again in ${Math.ceil((result.resetAt - Date.now()) / 1000)} seconds`,
        retryAfter: Math.ceil((result.resetAt - Date.now()) / 1000),
      });
    }

    next();
  } catch (error) {
    // При ошибке Redis пропускаем запрос (fallback)
    console.error('Rate limit error:', error);
    next();
  }
};

/**
 * Базовый rate limiter через express-rate-limit
 */
export const basicRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 минут
  max: 100, // максимум 100 запросов
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Строгий rate limiter для API endpoints
 */
export const strictRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 минута
  max: 20, // максимум 20 запросов
  message: 'Too many requests, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

