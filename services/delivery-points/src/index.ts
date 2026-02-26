import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import {
  getAllDeliveryPoints,
  getDeliveryPoint,
  createDeliveryPointHandler,
  updateDeliveryPointHandler,
  deleteDeliveryPointHandler,
  createDeliveryPointsBatchHandler,
  deleteDeliveryPointsBatchHandler,
} from './controllers/delivery-points.controller';
import { logger } from './utils/logger';
import { createMetricsMiddleware, metricsHandler } from '../../../shared/metrics-middleware';

// Загружаем .env из корня проекта
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(createMetricsMiddleware('delivery-points'));

// Metrics endpoint
app.get('/metrics', metricsHandler);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'delivery-points',
    version: '1.0.0',
  });
});

// API Routes
app.get('/', getAllDeliveryPoints);
app.get('/:id', getDeliveryPoint);
app.post('/', createDeliveryPointHandler);
app.put('/:id', updateDeliveryPointHandler);
app.delete('/:id', deleteDeliveryPointHandler);
app.post('/batch', createDeliveryPointsBatchHandler);
app.delete('/batch', deleteDeliveryPointsBatchHandler);

// Запуск сервера
app.listen(PORT, () => {
  logger.info(`Delivery Points Service running on port ${PORT}`);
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

