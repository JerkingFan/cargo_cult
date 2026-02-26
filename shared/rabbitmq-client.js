/**
 * RabbitMQ клиент для микросервисов Cargo Cult (JavaScript версия)
 */

const amqp = require('amqplib');

let connection = null;
let channel = null;

/**
 * Инициализация подключения к RabbitMQ
 */
async function initRabbitMQ() {
  if (connection && channel) {
    return { connection, channel };
  }

  const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://cargo:cargo123@localhost:5672';

  try {
    connection = await amqp.connect(rabbitmqUrl);
    channel = await connection.createChannel();

    connection.on('error', (err) => {
      console.error('RabbitMQ Connection Error:', err);
    });

    connection.on('close', () => {
      console.log('RabbitMQ Connection closed');
      connection = null;
      channel = null;
    });

    console.log('RabbitMQ: Подключение установлено');
    return { connection, channel };
  } catch (error) {
    console.error('RabbitMQ: Ошибка подключения:', error);
    throw error;
  }
}

/**
 * Получение канала RabbitMQ
 */
async function getRabbitMQChannel() {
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
async function closeRabbitMQ() {
  if (channel) {
    await channel.close();
    channel = null;
  }
  if (connection) {
    await connection.close();
    connection = null;
  }
}

/**
 * Объявление очереди
 */
async function assertQueue(queueName, options = {}) {
  const ch = await getRabbitMQChannel();
  await ch.assertQueue(queueName, {
    durable: options.durable ?? true,
    exclusive: options.exclusive ?? false,
    autoDelete: options.autoDelete ?? false,
    arguments: options.arguments,
  });
}

/**
 * Публикация сообщения в очередь
 */
async function publishToQueue(queueName, message, options = {}) {
  try {
    const ch = await getRabbitMQChannel();
    await assertQueue(queueName);
    
    const messageBuffer = Buffer.from(JSON.stringify(message));
    const published = ch.sendToQueue(queueName, messageBuffer, {
      persistent: options.persistent ?? true,
      expiration: options.expiration,
      priority: options.priority,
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
async function publishToExchange(exchange, routingKey, message, options = {}) {
  try {
    const ch = await getRabbitMQChannel();
    await ch.assertExchange(exchange, 'topic', { durable: true });
    
    const messageBuffer = Buffer.from(JSON.stringify(message));
    const published = ch.publish(exchange, routingKey, messageBuffer, {
      persistent: options.persistent ?? true,
      expiration: options.expiration,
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
async function consumeQueue(queueName, handler, options = {}) {
  const ch = await getRabbitMQChannel();
  await assertQueue(queueName);

  if (options.prefetch) {
    await ch.prefetch(options.prefetch);
  }

  await ch.consume(
    queueName,
    async (msg) => {
      if (!msg) return;

      try {
        const message = JSON.parse(msg.content.toString());
        await handler(message, msg);
        
        if (!options.noAck) {
          ch.ack(msg);
        }
      } catch (error) {
        console.error(`RabbitMQ consume error in queue ${queueName}:`, error);
        if (!options.noAck) {
          ch.nack(msg, false, true);
        }
      }
    },
    { noAck: options.noAck ?? false }
  );

  console.log(`RabbitMQ: Подписка на очередь ${queueName} установлена`);
}

/**
 * Получение одного сообщения из очереди
 */
async function getMessage(queueName) {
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
async function deleteQueue(queueName) {
  const ch = await getRabbitMQChannel();
  await ch.deleteQueue(queueName);
}

/**
 * Очистка очереди
 */
async function purgeQueue(queueName) {
  const ch = await getRabbitMQChannel();
  return await ch.purgeQueue(queueName);
}

/**
 * Получение информации об очереди
 */
async function getQueueInfo(queueName) {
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

const QUEUES = {
  ROUTE_OPTIMIZATION: 'route.optimization',
  ROUTE_CALCULATION: 'route.calculation',
  ML_PREDICTIONS: 'ml.predictions',
  NOTIFICATIONS: 'notifications',
};

const EXCHANGES = {
  ROUTES: 'routes',
  EVENTS: 'events',
};

const ROUTING_KEYS = {
  ROUTE_OPTIMIZED: 'route.optimized',
  ROUTE_CALCULATED: 'route.calculated',
  ML_PREDICTION_COMPLETE: 'ml.prediction.complete',
};

module.exports = {
  initRabbitMQ,
  getRabbitMQChannel,
  closeRabbitMQ,
  assertQueue,
  publishToQueue,
  publishToExchange,
  consumeQueue,
  getMessage,
  deleteQueue,
  purgeQueue,
  getQueueInfo,
  QUEUES,
  EXCHANGES,
  ROUTING_KEYS,
};

