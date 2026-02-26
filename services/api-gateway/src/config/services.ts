/**
 * Конфигурация микросервисов
 */

export const SERVICE_URLS = {
  DELIVERY_POINTS: process.env.DELIVERY_POINTS_SERVICE_URL || 'http://delivery-points:3001',
  VEHICLES: process.env.VEHICLES_SERVICE_URL || 'http://vehicles:3002',
  ROUTE_OPTIMIZATION: process.env.ROUTE_OPTIMIZATION_SERVICE_URL || 'http://route-optimization:3003',
  ROUTING: process.env.ROUTING_SERVICE_URL || 'http://routing:3004',
  ML_SERVICE: process.env.ML_SERVICE_URL || 'http://ml-service:8008',
} as const;

export const SERVICE_TIMEOUTS = {
  DEFAULT: 30000, // 30 секунд
  OPTIMIZATION: 300000, // 5 минут для оптимизации
  ML_PREDICTION: 120000, // 2 минуты для ML
};

export interface ServiceConfig {
  url: string;
  timeout: number;
}

export const getServiceConfig = (service: keyof typeof SERVICE_URLS): ServiceConfig => {
  const url = SERVICE_URLS[service];
  let timeout: number = SERVICE_TIMEOUTS.DEFAULT;

  if (service === 'ROUTE_OPTIMIZATION') {
    timeout = SERVICE_TIMEOUTS.OPTIMIZATION;
  } else if (service === 'ML_SERVICE') {
    timeout = SERVICE_TIMEOUTS.ML_PREDICTION;
  }

  return { url, timeout };
};

