/**
 * Prometheus метрики для микросервисов
 */

import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';

// Создаем реестр метрик
export const register = new Registry();

// Собираем стандартные метрики Node.js
collectDefaultMetrics({ register });

// HTTP метрики
export const httpRequestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code', 'service'],
  buckets: [0.1, 0.5, 1, 2, 5, 10, 30],
  registers: [register],
});

export const httpRequestTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code', 'service'],
  registers: [register],
});

export const httpRequestErrors = new Counter({
  name: 'http_request_errors_total',
  help: 'Total number of HTTP request errors',
  labelNames: ['method', 'route', 'error_type', 'service'],
  registers: [register],
});

// Бизнес-метрики
export const optimizationRequests = new Counter({
  name: 'optimization_requests_total',
  help: 'Total number of optimization requests',
  labelNames: ['service', 'strategy', 'status'],
  registers: [register],
});

export const optimizationDuration = new Histogram({
  name: 'optimization_duration_seconds',
  help: 'Duration of optimization in seconds',
  labelNames: ['service', 'strategy'],
  buckets: [1, 5, 10, 30, 60, 120, 300],
  registers: [register],
});

export const cacheHits = new Counter({
  name: 'cache_hits_total',
  help: 'Total number of cache hits',
  labelNames: ['service', 'cache_type'],
  registers: [register],
});

export const cacheMisses = new Counter({
  name: 'cache_misses_total',
  help: 'Total number of cache misses',
  labelNames: ['service', 'cache_type'],
  registers: [register],
});

// Метрики очередей
export const queueMessagesPublished = new Counter({
  name: 'queue_messages_published_total',
  help: 'Total number of messages published to queue',
  labelNames: ['service', 'queue_name'],
  registers: [register],
});

export const queueMessagesConsumed = new Counter({
  name: 'queue_messages_consumed_total',
  help: 'Total number of messages consumed from queue',
  labelNames: ['service', 'queue_name'],
  registers: [register],
});

export const queueProcessingDuration = new Histogram({
  name: 'queue_processing_duration_seconds',
  help: 'Duration of queue message processing',
  labelNames: ['service', 'queue_name'],
  buckets: [0.1, 0.5, 1, 5, 10, 30, 60],
  registers: [register],
});

// Метрики базы данных
export const dbQueryDuration = new Histogram({
  name: 'db_query_duration_seconds',
  help: 'Duration of database queries',
  labelNames: ['service', 'operation', 'table'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 5],
  registers: [register],
});

export const dbQueryErrors = new Counter({
  name: 'db_query_errors_total',
  help: 'Total number of database query errors',
  labelNames: ['service', 'operation', 'table'],
  registers: [register],
});

// Метрики внешних сервисов
export const externalServiceDuration = new Histogram({
  name: 'external_service_duration_seconds',
  help: 'Duration of external service calls',
  labelNames: ['service', 'external_service', 'endpoint'],
  buckets: [0.1, 0.5, 1, 2, 5, 10],
  registers: [register],
});

export const externalServiceErrors = new Counter({
  name: 'external_service_errors_total',
  help: 'Total number of external service errors',
  labelNames: ['service', 'external_service', 'endpoint'],
  registers: [register],
});

// Метрики активных соединений
export const activeConnections = new Gauge({
  name: 'active_connections',
  help: 'Number of active connections',
  labelNames: ['service', 'connection_type'],
  registers: [register],
});

// Метрики памяти
export const memoryUsage = new Gauge({
  name: 'memory_usage_bytes',
  help: 'Memory usage in bytes',
  labelNames: ['service', 'type'],
  registers: [register],
});

/**
 * Middleware для Express для автоматического сбора HTTP метрик
 */
export function metricsMiddleware(serviceName: string) {
  return (req: any, res: any, next: any) => {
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
          ...labels,
          error_type: res.statusCode >= 500 ? 'server_error' : 'client_error',
        });
      }
    });

    next();
  };
}

