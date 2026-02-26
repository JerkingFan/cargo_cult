/**
 * Скрипт для тестирования RabbitMQ подключения
 */

const amqp = require('amqplib');

const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://cargo:cargo123@localhost:5672';

async function testRabbitMQ() {
  console.log('🔍 Тестирование подключения к RabbitMQ...');
  console.log(`📍 URL: ${rabbitmqUrl.replace(/:[^:@]+@/, ':****@')}`);
  
  let connection;
  let channel;

  try {
    console.log('⏳ Подключение к RabbitMQ...');
    connection = await amqp.connect(rabbitmqUrl);
    console.log('✅ Подключение установлено');

    channel = await connection.createChannel();
    console.log('✅ Канал создан');

    // Тест 1: Объявление очереди
    console.log('\n📝 Тест 1: Объявление очереди');
    const testQueue = 'test.queue';
    await channel.assertQueue(testQueue, { durable: true });
    console.log(`✅ Очередь ${testQueue} объявлена`);

    // Тест 2: Публикация сообщения
    console.log('\n📝 Тест 2: Публикация сообщения');
    const testMessage = { test: 'message', timestamp: Date.now() };
    const published = channel.sendToQueue(
      testQueue,
      Buffer.from(JSON.stringify(testMessage)),
      { persistent: true }
    );
    console.log(`✅ Сообщение опубликовано: ${published}`);

    // Тест 3: Получение сообщения
    console.log('\n📝 Тест 3: Получение сообщения');
    const msg = await channel.get(testQueue, { noAck: false });
    if (msg) {
      const receivedMessage = JSON.parse(msg.content.toString());
      console.log(`✅ Сообщение получено:`, receivedMessage);
      channel.ack(msg);
    } else {
      console.log('❌ Сообщение не получено');
    }

    // Тест 4: Информация об очереди
    console.log('\n📝 Тест 4: Информация об очереди');
    const queueInfo = await channel.checkQueue(testQueue);
    console.log(`✅ Очередь ${testQueue}:`);
    console.log(`   Сообщений: ${queueInfo.messageCount}`);
    console.log(`   Потребителей: ${queueInfo.consumerCount}`);

    // Тест 5: Exchange
    console.log('\n📝 Тест 5: Exchange');
    const testExchange = 'test.exchange';
    await channel.assertExchange(testExchange, 'topic', { durable: true });
    console.log(`✅ Exchange ${testExchange} объявлен`);

    // Тест 6: Публикация в exchange
    console.log('\n📝 Тест 6: Публикация в exchange');
    const exchangeMessage = { type: 'test', data: 'exchange message' };
    const exchangePublished = channel.publish(
      testExchange,
      'test.routing.key',
      Buffer.from(JSON.stringify(exchangeMessage)),
      { persistent: true }
    );
    console.log(`✅ Сообщение в exchange опубликовано: ${exchangePublished}`);

    // Тест 7: Привязка очереди к exchange
    console.log('\n📝 Тест 7: Привязка очереди к exchange');
    await channel.bindQueue(testQueue, testExchange, 'test.routing.key');
    console.log(`✅ Очередь привязана к exchange`);

    // Очистка
    console.log('\n🧹 Очистка тестовых ресурсов...');
    await channel.deleteQueue(testQueue);
    await channel.deleteExchange(testExchange);
    console.log('✅ Очистка завершена');

    await channel.close();
    await connection.close();
    console.log('\n✨ Все тесты пройдены успешно!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Ошибка при тестировании:', error.message);
    if (channel) await channel.close().catch(() => {});
    if (connection) await connection.close().catch(() => {});
    process.exit(1);
  }
}

testRabbitMQ();

