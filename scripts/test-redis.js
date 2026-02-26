/**
 * Скрипт для тестирования Redis подключения
 * 
 * Использование:
 * node scripts/test-redis.js
 */

const { createClient } = require('redis');

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

async function testRedis() {
  console.log('🔍 Тестирование подключения к Redis...');
  console.log(`📍 URL: ${redisUrl}`);
  
  const client = createClient({
    url: redisUrl,
  });

  client.on('error', (err) => {
    console.error('❌ Redis Client Error:', err.message);
    process.exit(1);
  });

  try {
    console.log('⏳ Подключение к Redis...');
    await client.connect();
    console.log('✅ Подключение установлено');

    // Тест 1: PING
    console.log('\n📝 Тест 1: PING');
    const pong = await client.ping();
    console.log(`✅ PING: ${pong}`);

    // Тест 2: SET/GET
    console.log('\n📝 Тест 2: SET/GET');
    await client.set('test:key', 'test:value', { EX: 60 });
    const value = await client.get('test:key');
    console.log(`✅ SET/GET: ${value}`);

    // Тест 3: JSON
    console.log('\n📝 Тест 3: JSON сериализация');
    const testObject = { name: 'Cargo Cult', version: '1.0.0' };
    await client.set('test:json', JSON.stringify(testObject), { EX: 60 });
    const jsonValue = JSON.parse(await client.get('test:json'));
    console.log(`✅ JSON:`, jsonValue);

    // Тест 4: TTL
    console.log('\n📝 Тест 4: TTL');
    const ttl = await client.ttl('test:key');
    console.log(`✅ TTL: ${ttl} секунд`);

    // Тест 5: EXISTS
    console.log('\n📝 Тест 5: EXISTS');
    const exists = await client.exists('test:key');
    console.log(`✅ EXISTS: ${exists > 0}`);

    // Тест 6: INCR
    console.log('\n📝 Тест 6: INCR');
    await client.del('test:counter');
    const counter1 = await client.incr('test:counter');
    const counter2 = await client.incr('test:counter');
    console.log(`✅ INCR: ${counter1}, ${counter2}`);

    // Тест 7: KEYS
    console.log('\n📝 Тест 7: KEYS (поиск)');
    const keys = await client.keys('test:*');
    console.log(`✅ Найдено ключей: ${keys.length}`);
    console.log(`   Ключи: ${keys.join(', ')}`);

    // Очистка тестовых ключей
    console.log('\n🧹 Очистка тестовых ключей...');
    await client.del(['test:key', 'test:json', 'test:counter']);
    console.log('✅ Очистка завершена');

    // Информация о сервере
    console.log('\n📊 Информация о Redis сервере:');
    const info = await client.info('server');
    const memory = await client.info('memory');
    console.log('✅ Информация получена');
    console.log('\n--- Server Info ---');
    console.log(info.split('\n').slice(0, 5).join('\n'));
    console.log('\n--- Memory Info ---');
    console.log(memory.split('\n').slice(0, 5).join('\n'));

    await client.quit();
    console.log('\n✨ Все тесты пройдены успешно!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Ошибка при тестировании:', error.message);
    await client.quit().catch(() => {});
    process.exit(1);
  }
}

testRedis();

