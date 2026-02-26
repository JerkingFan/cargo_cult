import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { Request, Response } from 'express';
import { getServiceConfig } from '../config/services';
import { logger } from './logger';

/**
 * Создание axios клиента для проксирования запросов
 */
export const createServiceClient = (serviceUrl: string, timeout: number): AxiosInstance => {
  return axios.create({
    baseURL: serviceUrl,
    timeout,
    headers: {
      'Content-Type': 'application/json',
    },
  });
};

/**
 * Проксирование запроса к микросервису
 */
export const proxyRequest = async (
  req: Request,
  res: Response,
  service: keyof typeof import('../config/services').SERVICE_URLS,
  path: string = ''
) => {
  try {
    const config = getServiceConfig(service);
    const client = createServiceClient(config.url, config.timeout);

    const method = req.method.toLowerCase() as 'get' | 'post' | 'put' | 'delete' | 'patch';
    const url = path || req.path.replace(`/api/${service.toLowerCase().replace('_', '-')}`, '');

    logger.info(`Proxying ${method.toUpperCase()} ${config.url}${url}`);

    const response = await client.request({
      method,
      url,
      data: req.body,
      params: req.query,
      headers: {
        ...req.headers,
        'x-request-id': req.headers['x-request-id'] || `req-${Date.now()}`,
      },
    });

    res.status(response.status).json(response.data);
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status || 500;
      const message = error.response?.data?.message || error.message;
      
      logger.error(`Service ${service} error:`, {
        status,
        message,
        url: error.config?.url,
      });

      return res.status(status).json({
        error: 'Service Error',
        message,
        service,
      });
    }

    logger.error(`Unexpected error proxying to ${service}:`, error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to proxy request',
    });
  }
};

