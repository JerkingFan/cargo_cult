/**
 * Middleware для логирования HTTP запросов с контекстом
 */

import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { logger } from './logger';

/**
 * Добавляет requestId к запросу и логирует запросы
 */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const requestId = (req.headers['x-request-id'] as string) || uuidv4();
  req.headers['x-request-id'] = requestId;
  
  const startTime = Date.now();
  const requestLogger = logger.child({ requestId });

  // Логируем входящий запрос
  requestLogger.info('Incoming request', {
    method: req.method,
    url: req.url,
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });

  // Перехватываем ответ для логирования
  const originalSend = res.send;
  res.send = function (body) {
    const duration = Date.now() - startTime;
    
    requestLogger.info('Outgoing response', {
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      duration,
      contentLength: res.get('content-length'),
    });

    return originalSend.call(this, body);
  };

  // Логируем ошибки
  res.on('finish', () => {
    if (res.statusCode >= 400) {
      const duration = Date.now() - startTime;
      requestLogger.warn('Request completed with error', {
        method: req.method,
        url: req.url,
        statusCode: res.statusCode,
        duration,
      });
    }
  });

  next();
}

/**
 * Middleware для логирования ошибок
 */
export function errorLogger(err: Error, req: Request, res: Response, next: NextFunction) {
  const requestId = req.headers['x-request-id'] as string;
  const errorLogger = logger.child({ requestId });

  errorLogger.error('Request error', {
    method: req.method,
    url: req.url,
    error: {
      message: err.message,
      stack: err.stack,
      name: err.name,
    },
  });

  next(err);
}

