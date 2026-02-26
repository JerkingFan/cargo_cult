/**
 * Express middleware для сбора Prometheus метрик
 */

import { Request, Response, NextFunction } from 'express';
import { register, httpRequestDuration, httpRequestTotal, httpRequestErrors } from './metrics';

/**
 * Middleware для сбора HTTP метрик
 */
export function createMetricsMiddleware(serviceName: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    const route = req.route?.path || req.path || 'unknown';

    res.on('finish', () => {
      const duration = (Date.now() - start) / 1000;
      const labels = {
        method: req.method,
        route,
        status_code: res.statusCode,
        service: serviceName,
      };

      httpRequestDuration.observe(labels, duration);
      httpRequestTotal.inc(labels);

      if (res.statusCode >= 400) {
        httpRequestErrors.inc({
          method: req.method,
          route,
          error_type: res.statusCode >= 500 ? 'server_error' : 'client_error',
          service: serviceName,
        });
      }
    });

    next();
  };
}

/**
 * Handler для эндпоинта /metrics
 */
export async function metricsHandler(req: Request, res: Response) {
  try {
    res.set('Content-Type', register.contentType);
    const metrics = await register.metrics();
    res.end(metrics);
  } catch (error: any) {
    res.status(500).end(error.message);
  }
}

