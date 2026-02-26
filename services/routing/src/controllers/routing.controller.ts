import { Request, Response } from 'express';
import { getRouteBetweenPoints, getRouteThroughPoints } from '../services/osrm.service';
import { logger } from '../utils/logger';

/**
 * POST /calculate - Рассчитать маршрут между двумя точками
 */
export async function calculateRoute(req: Request, res: Response) {
  try {
    const { from, to } = req.body;

    if (!from || !to) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing required fields: from, to',
      });
    }

    if (!Array.isArray(from) || from.length !== 2) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'from must be an array of [lat, lng]',
      });
    }

    if (!Array.isArray(to) || to.length !== 2) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'to must be an array of [lat, lng]',
      });
    }

    // Приведение типов к [number, number]
    const fromPoint: [number, number] = [Number(from[0]), Number(from[1])];
    const toPoint: [number, number] = [Number(to[0]), Number(to[1])];

    const route = await getRouteBetweenPoints(fromPoint, toPoint);
    res.json(route);
  } catch (error: any) {
    logger.error('Error in calculateRoute:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to calculate route',
    });
  }
}

/**
 * POST /calculate/through - Рассчитать маршрут через несколько точек
 */
export async function calculateRouteThroughPoints(req: Request, res: Response) {
  try {
    const { points } = req.body;

    if (!points || !Array.isArray(points) || points.length < 2) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'points must be an array of at least 2 points [lat, lng]',
      });
    }

    // Валидация формата точек
    for (let i = 0; i < points.length; i++) {
      if (!Array.isArray(points[i]) || points[i].length !== 2) {
        return res.status(400).json({
          error: 'Bad Request',
          message: `Point ${i} must be an array of [lat, lng]`,
        });
      }
    }

    const route = await getRouteThroughPoints(points);
    res.json(route);
  } catch (error: any) {
    logger.error('Error in calculateRouteThroughPoints:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to calculate route through points',
    });
  }
}

/**
 * GET /health/osrm - Проверка доступности OSRM серверов
 */
export async function checkOSRMHealth(req: Request, res: Response) {
  try {
    const { getOSRMConfig } = await import('../config/osrm.config');
    const config = getOSRMConfig();
    const axios = (await import('axios')).default;

    const results = await Promise.allSettled(
      config.servers.map(async (server) => {
        try {
          const response = await axios.get(`${server}/route/v1/driving/55.7558,37.6176;55.7520,37.6156?overview=false`, {
            timeout: 5000,
          });
          return {
            server,
            status: 'ok',
            responseTime: response.headers['x-response-time'] || 'unknown',
          };
        } catch (error: any) {
          return {
            server,
            status: 'error',
            error: error.message,
          };
        }
      })
    );

    const health = results.map((result, index) => {
      if (result.status === 'fulfilled') {
        // result.value уже содержит server
        return result.value;
      } else {
        // Для rejected промисов создаем объект с server из конфига
        return {
          server: config.servers[index],
          status: 'error',
          error: result.reason?.message || String(result.reason),
        };
      }
    });

    res.json({
      servers: health,
      config: {
        timeout: config.timeout,
        retries: config.retries,
        cacheEnabled: config.cacheEnabled,
      },
    });
  } catch (error: any) {
    logger.error('Error in checkOSRMHealth:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to check OSRM health',
    });
  }
}

