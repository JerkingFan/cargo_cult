import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import {
  getAllVehicles,
  getVehicle,
  createVehicleHandler,
  updateVehicleHandler,
  deleteVehicleHandler,
  createVehiclesBatchHandler,
  deleteVehiclesBatchHandler,
} from './controllers/vehicles.controller';
import { logger } from './utils/logger';
import { createMetricsMiddleware, metricsHandler } from '../../../shared/metrics-middleware';

// Загружаем .env из корня проекта
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());
app.use(createMetricsMiddleware('vehicles'));

// Metrics endpoint
app.get('/metrics', metricsHandler);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'vehicles',
    version: '1.0.0',
  });
});

// API Routes
app.get('/', getAllVehicles);
app.get('/:id', getVehicle);
app.post('/', createVehicleHandler);
app.put('/:id', updateVehicleHandler);
app.delete('/:id', deleteVehicleHandler);
app.post('/batch', createVehiclesBatchHandler);
app.delete('/batch', deleteVehiclesBatchHandler);

// Запуск сервера
app.listen(PORT, () => {
  logger.info(`Vehicles Service running on port ${PORT}`);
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

