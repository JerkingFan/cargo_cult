import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './swagger/swagger';
import { aggregateSchemas, clearSchemaCache, getServicesInfo } from './swagger/aggregator';
import { logger } from './middleware/logger';
import { requestLogger, errorLogger } from './middleware/request-logger';
import { metricsMiddleware, metricsHandler } from './middleware/metrics';
import { errorHandler } from './middleware/errorHandler';
import deliveryPointsRoutes from './routes/delivery-points';
import vehiclesRoutes from './routes/vehicles';
import routesRoutes from './routes/routes';
import optimizationRoutes from './routes/optimization';

// Загрузка переменных окружения из корня проекта
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger); // Логирование запросов с контекстом
app.use(morgan('combined', { stream: { write: (message) => logger.info(message.trim()) } }));

// Swagger documentation - агрегированная схема (совместима с OpenAPI 3.0)
interface AggregatedSpec {
  openapi?: string;
  info?: Record<string, unknown>;
  servers?: Array<Record<string, unknown>>;
  tags?: Array<{ name: string; description?: string }>;
  paths?: Record<string, unknown>;
  components?: {
    schemas?: Record<string, unknown>;
    securitySchemes?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

let aggregatedSpec: AggregatedSpec = swaggerSpec;

// Функция для обновления агрегированной схемы
async function updateAggregatedSpec() {
  try {
    const aggregated: AggregatedSpec = await aggregateSchemas();
    // Объединяем с базовой схемой API Gateway
    aggregatedSpec = {
      ...aggregated,
      paths: {
        ...(aggregated.paths || {}),
        ...(swaggerSpec.paths || {}),
      },
      components: {
        ...(aggregated.components || {}),
        schemas: {
          ...(aggregated.components?.schemas || {}),
          ...(swaggerSpec.components?.schemas || {}),
        },
        securitySchemes: {
          ...(aggregated.components?.securitySchemes || {}),
          ...(swaggerSpec.components?.securitySchemes || {}),
        },
      },
      tags: [
        ...(aggregated.tags || []),
        ...(swaggerSpec.tags || []).filter(
          (tag) => !(aggregated.tags || []).some((t) => t.name === tag.name)
        ),
      ],
    };
    logger.info('Aggregated OpenAPI schema updated');
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.error(`Error updating aggregated schema: ${msg}`);
    aggregatedSpec = swaggerSpec;
  }
}

// Обновляем схему при старте
updateAggregatedSpec();

// Обновляем схему каждые 5 минут
setInterval(() => {
  updateAggregatedSpec();
}, 5 * 60 * 1000);

// Swagger UI с агрегированной документацией
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(aggregatedSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Cargo Cult API - Unified Documentation',
}));

// Эндпоинт для получения агрегированной OpenAPI схемы
app.get('/openapi.json', async (req, res) => {
  try {
    await updateAggregatedSpec();
    res.json(aggregatedSpec);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.error(`Error serving OpenAPI schema: ${msg}`);
    res.status(500).json({ error: 'Failed to generate OpenAPI schema' });
  }
});

// Эндпоинт для информации о сервисах
app.get('/api/services/info', async (req, res) => {
  try {
    const servicesInfo = await getServicesInfo();
    res.json({ services: servicesInfo });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.error(`Error getting services info: ${msg}`);
    res.status(500).json({ error: 'Failed to get services info' });
  }
});

// Эндпоинт для очистки кэша схем
app.post('/api/docs/refresh', async (req, res) => {
  try {
    clearSchemaCache();
    await updateAggregatedSpec();
    res.json({ message: 'Documentation cache refreshed successfully' });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.error(`Error refreshing documentation: ${msg}`);
    res.status(500).json({ error: 'Failed to refresh documentation' });
  }
});

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Проверка работоспособности API Gateway
 *     description: Возвращает статус сервиса API Gateway
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Сервис работает
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: "ok"
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                 service:
 *                   type: string
 *                   example: "api-gateway"
 *                 version:
 *                   type: string
 *                   example: "1.0.0"
 */
/**
 * GET /metrics - Prometheus metrics
 */
app.get('/metrics', metricsHandler);

// Root endpoint - информация об API Gateway
app.get('/', (req, res) => {
  res.json({
    service: 'api-gateway',
    version: '1.0.0',
    description: 'Cargo Cult API Gateway - единая точка входа для всех микросервисов',
    timestamp: new Date().toISOString(),
    endpoints: {
      health: '/health',
      documentation: '/api-docs',
      openapi: '/openapi.json',
      metrics: '/metrics',
      services: {
        deliveryPoints: '/api/delivery-points',
        vehicles: '/api/vehicles',
        routes: '/api/routes',
        optimization: '/api/optimization',
      },
    },
  });
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'api-gateway',
    version: '1.0.0',
  });
});

// API Routes
app.use('/api/delivery-points', deliveryPointsRoutes);
app.use('/api/vehicles', vehiclesRoutes);
app.use('/api/routes', routesRoutes);
app.use('/api/optimization', optimizationRoutes);

// Error handling
app.use(errorLogger); // Логирование ошибок с контекстом
app.use(errorHandler);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.path} not found`,
  });
});

// Запуск сервера
app.listen(PORT, () => {
  logger.info(`API Gateway running on port ${PORT}`);
  logger.info(`Swagger documentation: http://localhost:${PORT}/api-docs`);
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

