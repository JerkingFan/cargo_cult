import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { calculateRoute, calculateRouteThroughPoints, checkOSRMHealth } from './controllers/routing.controller';
import { logger } from './utils/logger';
import { createMetricsMiddleware, metricsHandler } from '../../../shared/metrics-middleware';

// Загружаем .env из корня проекта
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const app = express();
const PORT = process.env.PORT || 3004;

app.use(cors());
app.use(express.json());
app.use(createMetricsMiddleware('routing'));

// Root endpoint - информация о сервисе
app.get('/', (req, res) => {
  res.json({
    service: 'routing',
    version: '1.0.0',
    description: 'Routing Service - интеграция с OSRM для расчета маршрутов',
    timestamp: new Date().toISOString(),
    endpoints: {
      health: '/health',
      osrmHealth: '/health/osrm',
      metrics: '/metrics',
      calculate: 'POST /calculate',
      calculateThrough: 'POST /calculate/through',
    },
  });
});

// Metrics endpoint
app.get('/metrics', metricsHandler);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'routing',
    version: '1.0.0',
  });
});

// OSRM health check
app.get('/health/osrm', checkOSRMHealth);

// API Routes
app.post('/calculate', calculateRoute);
app.post('/calculate/through', calculateRouteThroughPoints);

// Запуск сервера
app.listen(PORT, () => {
  logger.info(`Routing Service running on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  process.exit(0);
});

