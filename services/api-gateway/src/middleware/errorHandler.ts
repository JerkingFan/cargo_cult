import { Request, Response, NextFunction } from 'express';
import { logger } from './logger';
import axios from 'axios';

export interface ApiError extends Error {
  statusCode?: number;
  isAxiosError?: boolean;
}

export const errorHandler = (
  err: ApiError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  logger.error('Error:', {
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
  });

  // Обработка Axios ошибок (ошибки от микросервисов)
  if (axios.isAxiosError(err)) {
    const statusCode = err.response?.status || 500;
    const message = err.response?.data?.message || err.message || 'Internal Server Error';
    
    return res.status(statusCode).json({
      error: 'Service Error',
      message,
      service: err.config?.url,
    });
  }

  // Обработка обычных ошибок
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  res.status(statusCode).json({
    error: statusCode >= 500 ? 'Internal Server Error' : 'Client Error',
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

