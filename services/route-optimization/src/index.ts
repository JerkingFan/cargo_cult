import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { optimizeRoutesSync, optimizeRoutesAsync, getOptimizationStatusHandler } from './controllers/optimization.controller';
import { startOptimizationConsumer } from './queue/optimization.queue';
import { logger } from './utils/logger';
import { createMetricsMiddleware, metricsHandler } from '../../../shared/metrics-middleware';

// Загружаем .env из корня проекта
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const app = express();
const PORT = process.env.PORT || 3003;

app.use(cors());
app.use(express.json());
app.use(createMetricsMiddleware('route-optimization'));

// Metrics endpoint
app.get('/metrics', metricsHandler);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'route-optimization',
    version: '1.0.0',
  });
});

// API Routes
app.post('/optimize', optimizeRoutesSync);
app.post('/optimize/async', optimizeRoutesAsync);
app.get('/optimize/status/:requestId', getOptimizationStatusHandler);

// Запуск сервера
app.listen(PORT, async () => {
  logger.info(`Route Optimization Service running on port ${PORT}`);
  
  // Запуск consumer для очереди (не критично, если RabbitMQ недоступен)
  try {
    await startOptimizationConsumer();
  } catch (error: any) {
    // Не критично - сервис работает без очереди
    if (error?.code === 'ECONNREFUSED' || error?.message?.includes('ECONNREFUSED')) {
      logger.warn('RabbitMQ недоступен, оптимизация будет работать в синхронном режиме');
    } else {
    logger.error('Failed to start optimization consumer:', error);
    }
  }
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

