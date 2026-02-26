/**
 * Prometheus метрики для API Gateway
 */

import { createMetricsMiddleware, metricsHandler } from '../../../../shared/metrics-middleware';

export const metricsMiddleware = createMetricsMiddleware('api-gateway');
export { metricsHandler };

