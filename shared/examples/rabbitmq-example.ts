/**
 * Примеры использования RabbitMQ клиента
 */

import {
  publishToQueue,
  consumeQueue,
  QUEUES,
  closeRabbitMQ,
} from '../rabbitmq-client';

// Пример 1: Публикация задачи оптимизации маршрутов
async function publishOptimizationTask() {
  const task = {
    requestId: 'req-123',
    points: [
      { id: '1', coordinates: [55.7558, 37.6176] },
      { id: '2', coordinates: [55.7520, 37.6156] },
    ],
    vehicles: [{ id: 'v1', capacity: 1000 }],
    settings: { minimizeDistance: true },
  };

  const published = await publishToQueue(QUEUES.ROUTE_OPTIMIZATION, task);
  console.log('Задача опубликована:', published);
}

// Пример 2: Обработка задач оптимизации
async function consumeOptimizationTasks() {
  await consumeQueue(
    QUEUES.ROUTE_OPTIMIZATION,
    async (message, msg) => {
      console.log('Получена задача оптимизации:', message.requestId);
      
      // Выполнение оптимизации
      const routes = await optimizeRoutes(message);
      
      // Публикация результата (можно в другую очередь или через WebSocket)
      console.log('Оптимизация завершена:', routes);
    },
    { prefetch: 1 } // Обрабатываем по одной задаче
  );
}

// Пример 3: Асинхронная обработка с retry
async function consumeWithRetry() {
  await consumeQueue(
    QUEUES.ROUTE_OPTIMIZATION,
    async (message, msg) => {
      try {
        await processTask(message);
      } catch (error) {
        // При ошибке сообщение вернется в очередь
        throw error;
      }
    }
  );
}

async function optimizeRoutes(task: any): Promise<any[]> {
  // Заглушка
  return [];
}

async function processTask(task: any): Promise<void> {
  // Заглушка
}

// Запуск примеров
if (require.main === module) {
  (async () => {
    await publishOptimizationTask();
    await consumeOptimizationTasks();
    
    // Оставить работать
    process.on('SIGINT', async () => {
      await closeRabbitMQ();
      process.exit(0);
    });
  })();
}

