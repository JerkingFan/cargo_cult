/**
 * Глобальная настройка для тестов
 */

// Увеличиваем timeout для интеграционных тестов
jest.setTimeout(30000);

// Мокируем переменные окружения
process.env.NODE_ENV = 'test';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
process.env.RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://cargo:cargo123@localhost:5672';

// Отключаем логирование в тестах (опционально)
if (process.env.SILENT_TESTS === 'true') {
  global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
}

