import { consumeQueue, publishToQueue, QUEUES } from '../../../../shared/rabbitmq-client';
import { ConsumeMessage } from 'amqplib';
import { OptimizationRequest } from '../types/optimization.types';
import { optimizeRoutes } from '../services/optimization.service';
import { setOptimizationStatus, getOptimizationStatus as getStatusFromCache } from '../cache/redis.cache';
import { logger } from '../utils/logger';

/**
 * Обработка задач оптимизации из очереди RabbitMQ
 * 
 * Поток обработки:
 * 1. Получение задачи из очереди 'route.optimization'
 * 2. Установка статуса 'processing' в Redis
 * 3. Выполнение оптимизации маршрутов
 * 4. Сохранение результата в Redis со статусом 'completed'
 * 5. Публикация результата в очередь 'route.optimization.results' (опционально)
 */
export async function startOptimizationConsumer() {
  await consumeQueue(
    QUEUES.ROUTE_OPTIMIZATION,
    async (message: OptimizationRequest, msg: ConsumeMessage) => {
      const { requestId, points, vehicles, settings } = message;
      
      logger.info(`Processing optimization request: ${requestId}`);
      
      try {
        // Устанавливаем статус "processing"
        await setOptimizationStatus(requestId, 'processing');
        
        const startTime = Date.now();
        
        // Выполняем оптимизацию
        const routes = await optimizeRoutes(points, vehicles, settings);
        
        const executionTime = Date.now() - startTime;
        
        // Сохраняем результат в Redis
        await setOptimizationStatus(requestId, 'completed', routes);
        
        // Публикуем результат в очередь результатов (для других сервисов)
        await publishToQueue('route.optimization.results', {
          requestId,
          routes,
          executionTime,
          timestamp: new Date().toISOString(),
        }, {
          persistent: true,
        });
        
        logger.info(`Optimization completed: ${requestId} in ${executionTime}ms`);
      } catch (error: any) {
        logger.error(`Optimization error for ${requestId}:`, error);
        await setOptimizationStatus(requestId, 'error', undefined, error.message || 'Unknown error');
      }
    },
    { prefetch: 1 } // Обрабатываем по одной задаче для стабильности
  );
  
  logger.info('Optimization queue consumer started');
}

/**
 * Публикация задачи оптимизации в очередь
 */
export async function publishOptimizationTask(
  request: OptimizationRequest
): Promise<boolean> {
  try {
    await setOptimizationStatus(request.requestId, 'pending');
    const published = await publishToQueue(QUEUES.ROUTE_OPTIMIZATION, request, {
      persistent: true,
    });
    
    if (published) {
      logger.info(`Optimization task published: ${request.requestId}`);
    } else {
      logger.warn(`Failed to publish optimization task: ${request.requestId}`);
      await setOptimizationStatus(request.requestId, 'error', undefined, 'Failed to publish task to queue');
    }
    
    return published;
  } catch (error: any) {
    logger.error('Error publishing optimization task:', error);
    await setOptimizationStatus(request.requestId, 'error', undefined, error.message || 'Unknown error');
    return false;
  }
}

/**
 * Получение статуса задачи оптимизации
 */
export async function getOptimizationStatus(requestId: string) {
  return await getStatusFromCache(requestId);
}

