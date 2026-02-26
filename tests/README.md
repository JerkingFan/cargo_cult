# Тестирование Cargo Cult

## Структура тестов

```
tests/
├── unit/              # Unit тесты для отдельных компонентов
├── integration/       # Integration тесты для взаимодействия сервисов
├── e2e/              # End-to-end тесты для полного flow
├── load/             # Нагрузочное тестирование
├── setup.ts          # Глобальная настройка
├── jest.config.js    # Конфигурация Jest
└── package.json      # Зависимости для тестов
```

## Установка

```bash
cd tests
npm install
```

## Запуск тестов

### Все тесты
```bash
npm test
```

### Unit тесты
```bash
npm run test:unit
```

### Integration тесты
```bash
npm run test:integration
```

### E2E тесты
```bash
npm run test:e2e
```

### Нагрузочное тестирование
```bash
npm run test:load
```

### С покрытием кода
```bash
npm run test:coverage
```

## Требования

Для запуска тестов необходимо:

1. **Запущенные сервисы** (через Docker Compose):
   ```bash
   docker-compose up -d
   ```

2. **Переменные окружения** (опционально):
   - `API_GATEWAY_URL` - URL API Gateway (по умолчанию: http://localhost:3000)
   - `REDIS_URL` - URL Redis (по умолчанию: redis://localhost:6379)
   - `RABBITMQ_URL` - URL RabbitMQ (по умолчанию: amqp://cargo:cargo123@localhost:5672)

## Типы тестов

### Unit тесты
Тестируют отдельные функции и компоненты в изоляции:
- Helpers и утилиты
- Алгоритмы оптимизации
- Валидация данных

### Integration тесты
Тестируют взаимодействие между сервисами:
- API Gateway -> Микросервисы
- Redis кэширование
- RabbitMQ очереди

### E2E тесты
Тестируют полный flow приложения:
- Создание точки доставки
- Создание транспортного средства
- Оптимизация маршрутов
- Асинхронная обработка

### Нагрузочное тестирование
Проверяет производительность под нагрузкой:
- RPS (Requests Per Second)
- Latency
- Throughput
- Error rate

## Примеры

### Запуск конкретного теста
```bash
jest tests/unit/route-optimization.test.ts
```

### Запуск в watch режиме
```bash
npm run test:watch
```

### Запуск с детальным выводом
```bash
jest --verbose
```

