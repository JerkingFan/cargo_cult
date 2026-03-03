/**
 * RabbitMQ клиент для микросервисов Cargo Cult
 */

import amqp, { Connection, Channel, ConsumeMessage } from 'amqplib';

let connection: Connection | null = null;
let channel: Channel | null = null;

/**
 * Инициализация подключения к RabbitMQ
 */
let lastConnectAttempt = 0;
const RETRY_AFTER_MS = 15_000;

export async function initRabbitMQ(): Promise<{ connection: Connection; channel: Channel }> {
  if (connection && channel) {
    return { connection, channel };
  }
  if (lastConnectAttempt && Date.now() - lastConnectAttempt < RETRY_AFTER_MS) {
    throw new Error('RabbitMQ недоступен, повтор через 15 сек');
  }
  lastConnectAttempt = Date.now();

  const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://cargo:cargo123@localhost:5672';

  try {
    const conn = await Promise.race([
      amqp.connect(rabbitmqUrl),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Connection timeout')), 5000)),
    ]) as any;

    connection = conn as unknown as Connection;
    const ch = await conn.createChannel();
    channel = ch as unknown as Channel;

    conn.on('error', (err: Error) => {
      console.error('RabbitMQ Connection Error:', err);
      connection = null;
      channel = null;
    });

    conn.on('close', () => {
      console.log('RabbitMQ Connection closed');
      connection = null;
      channel = null;
    });

    console.log('RabbitMQ: Подключение установлено');
    if (!connection || !channel) {
      throw new Error('Failed to initialize RabbitMQ connection');
    }
    return { connection, channel };
  } catch (error: any) {
    connection = null;
    channel = null;
    if (error?.code === 'ECONNREFUSED' || error?.message?.includes('ECONNREFUSED')) {
      console.warn('RabbitMQ: недоступен, повтор через 15 сек');
    } else {
      console.error('RabbitMQ: Ошибка подключения:', error);
    }
    throw error;
  }
}

/**
 * Получение канала RabbitMQ
 */
export async function getRabbitMQChannel(): Promise<Channel> {
  if (!channel || !connection) {
    await initRabbitMQ();
  }
  if (!channel) {
    throw new Error('RabbitMQ channel не инициализирован');
  }
  return channel;
}

/**
 * Закрытие подключения
 */
export async function closeRabbitMQ(): Promise<void> {
  if (channel) {
    try {
      await channel.close();
    } catch (error) {
      console.error('Error closing channel:', error);
    }
    channel = null;
  }
  if (connection) {
    try {
      // В amqplib Connection закрывается автоматически при закрытии всех каналов
      // Или можно использовать connection.close() если доступен
      const conn = connection as any;
      if (typeof conn.close === 'function') {
        await conn.close();
      }
    } catch (error) {
      console.error('Error closing connection:', error);
    }
    connection = null;
  }
}

/**
 * Объявление очереди
 */
export async function assertQueue(
  queueName: string,
  options?: {
    durable?: boolean;
    exclusive?: boolean;
    autoDelete?: boolean;
    arguments?: any;
  }
): Promise<void> {
  const ch = await getRabbitMQChannel();
  await ch.assertQueue(queueName, {
    durable: options?.durable ?? true,
    exclusive: options?.exclusive ?? false,
    autoDelete: options?.autoDelete ?? false,
    arguments: options?.arguments,
  });
}

/**
 * Публикация сообщения в очередь
 */
export async function publishToQueue(
  queueName: string,
  message: any,
  options?: {
    persistent?: boolean;
    expiration?: string;
    priority?: number;
  }
): Promise<boolean> {
  try {
    const ch = await getRabbitMQChannel();
    await assertQueue(queueName);
    
    const messageBuffer = Buffer.from(JSON.stringify(message));
    const published = ch.sendToQueue(queueName, messageBuffer, {
      persistent: options?.persistent ?? true,
      expiration: options?.expiration,
      priority: options?.priority,
    });

    return published;
  } catch (error) {
    console.error(`RabbitMQ publish error to queue ${queueName}:`, error);
    return false;
  }
}

/**
 * Публикация в exchange
 */
export async function publishToExchange(
  exchange: string,
  routingKey: string,
  message: any,
  options?: {
    persistent?: boolean;
    expiration?: string;
  }
): Promise<boolean> {
  try {
    const ch = await getRabbitMQChannel();
    await ch.assertExchange(exchange, 'topic', { durable: true });
    
    const messageBuffer = Buffer.from(JSON.stringify(message));
    const published = ch.publish(exchange, routingKey, messageBuffer, {
      persistent: options?.persistent ?? true,
      expiration: options?.expiration,
    });

    return published;
  } catch (error) {
    console.error(`RabbitMQ publish error to exchange ${exchange}:`, error);
    return false;
  }
}

/**
 * Подписка на очередь
 */
export async function consumeQueue(
  queueName: string,
  handler: (message: any, msg: ConsumeMessage) => Promise<void>,
  options?: {
    prefetch?: number;
    noAck?: boolean;
  }
): Promise<void> {
  const ch = await getRabbitMQChannel();
  await assertQueue(queueName);

  if (options?.prefetch) {
    await ch.prefetch(options.prefetch);
  }

  await ch.consume(
    queueName,
    async (msg: ConsumeMessage | null) => {
      if (!msg) return;

      try {
        const message = JSON.parse(msg.content.toString());
        await handler(message, msg);
        
        if (!options?.noAck) {
          ch.ack(msg);
        }
      } catch (error) {
        console.error(`RabbitMQ consume error in queue ${queueName}:`, error);
        if (!options?.noAck) {
          ch.nack(msg, false, true); // Возвращаем в очередь
        }
      }
    },
    { noAck: options?.noAck ?? false }
  );

  console.log(`RabbitMQ: Подписка на очередь ${queueName} установлена`);
}

/**
 * Получение одного сообщения из очереди
 */
export async function getMessage(queueName: string): Promise<any | null> {
  try {
    const ch = await getRabbitMQChannel();
    await assertQueue(queueName);
    
    const msg = await ch.get(queueName, { noAck: false });
    if (!msg) {
      return null;
    }

    const message = JSON.parse(msg.content.toString());
    ch.ack(msg);
    return message;
  } catch (error) {
    console.error(`RabbitMQ getMessage error from queue ${queueName}:`, error);
    return null;
  }
}

/**
 * Удаление очереди
 */
export async function deleteQueue(queueName: string): Promise<void> {
  const ch = await getRabbitMQChannel();
  await ch.deleteQueue(queueName);
}

/**
 * Очистка очереди
 */
export async function purgeQueue(queueName: string): Promise<number> {
  const ch = await getRabbitMQChannel();
  const result = await ch.purgeQueue(queueName);
  return result.messageCount;
}

/**
 * Получение информации об очереди
 */
export async function getQueueInfo(queueName: string): Promise<{
  messageCount: number;
  consumerCount: number;
} | null> {
  try {
    const ch = await getRabbitMQChannel();
    const queue = await ch.checkQueue(queueName);
    return {
      messageCount: queue.messageCount,
      consumerCount: queue.consumerCount,
    };
  } catch (error) {
    console.error(`RabbitMQ getQueueInfo error for ${queueName}:`, error);
    return null;
  }
}

/**
 * Очереди проекта
 */
export const QUEUES = {
  ROUTE_OPTIMIZATION: 'route.optimization',
  ROUTE_CALCULATION: 'route.calculation',
  ML_PREDICTIONS: 'ml.predictions',
  NOTIFICATIONS: 'notifications',
} as const;

/**
 * Exchanges проекта
 */
export const EXCHANGES = {
  ROUTES: 'routes',
  EVENTS: 'events',
} as const;

/**
 * Routing keys
 */
export const ROUTING_KEYS = {
  ROUTE_OPTIMIZED: 'route.optimized',
  ROUTE_CALCULATED: 'route.calculated',
  ML_PREDICTION_COMPLETE: 'ml.prediction.complete',
} as const;

