import { Request, Response, NextFunction } from 'express';

/**
 * Простая аутентификация (заглушка)
 * В production нужно использовать JWT или OAuth
 */
export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  // Проверка API ключа из заголовка
  const apiKey = req.headers['x-api-key'];
  
  // В production проверять ключ из базы данных или переменных окружения
  const validApiKey = process.env.API_KEY;
  
  if (validApiKey && apiKey !== validApiKey) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid API key',
    });
  }

  // Если API_KEY не установлен, пропускаем (для разработки)
  next();
};

/**
 * Опциональная аутентификация
 */
export const optionalAuth = (req: Request, res: Response, next: NextFunction) => {
  // Всегда пропускаем, но можно добавить пользователя в req если есть токен
  next();
};

