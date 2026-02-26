# Централизованное логирование

## Обзор

Система использует Winston для структурированного логирования в формате JSON и опционально Loki для агрегации логов.

## Структура

### Shared Logger (`shared/logger.ts`)

Централизованный модуль логирования для всех микросервисов:

- **Структурированные логи в JSON** - для легкого парсинга и анализа
- **Контекстное логирование** - поддержка requestId, userId и других метаданных
- **Файловые логи** - автоматическое сохранение в production
- **Ротация логов** - ограничение размера файлов (10MB, 5 файлов)

### Использование

```typescript
import { logger } from './utils/logger';

// Простое логирование
logger.info('Service started');
logger.error('Error occurred', { error: error.message });

// Логирование с контекстом
const contextLogger = logger.child({ requestId: 'req-123' });
contextLogger.info('Processing request', { method: 'POST', url: '/api/optimize' });
```

## Формат логов

### JSON формат (production)

```json
{
  "timestamp": "2024-01-15 10:30:45.123",
  "level": "info",
  "message": "Processing request",
  "service": "api-gateway",
  "requestId": "req-123",
  "method": "POST",
  "url": "/api/optimize",
  "duration": 150
}
```

### Консольный формат (development)

```
2024-01-15 10:30:45 [api-gateway] info: Processing request [requestId: req-123] POST /api/optimize [200] [150ms]
```

## Переменные окружения

- `LOG_LEVEL` - уровень логирования (error, warn, info, debug, verbose)
- `LOG_DIR` - директория для файлов логов (по умолчанию: ./logs)
- `NODE_ENV` - окружение (development/production)

## Централизованная агрегация (Loki)

### Установка

```bash
# Запуск Loki + Promtail + Grafana
docker-compose -f docker-compose.yml -f docker-compose.logging.yml up -d
```

### Доступ

- **Grafana**: http://localhost:3001 (admin/admin123)
- **Loki**: http://localhost:3100

### Запросы в Grafana

```
# Все логи
{service=~".+"}

# Логи конкретного сервиса
{service="api-gateway"}

# Ошибки
{level="error"}

# Логи с requestId
{requestId="req-123"}

# Логи за последний час
{service=~".+"} |= "error"
```

## Структура файлов логов

```
logs/
├── api-gateway-combined.log      # Все логи API Gateway
├── api-gateway-error.log         # Только ошибки
├── api-gateway-exceptions.log     # Необработанные исключения
├── delivery-points-combined.log
├── delivery-points-error.log
├── route-optimization-combined.log
├── route-optimization-error.log
└── ...
```

## Best Practices

1. **Используйте контекст** - добавляйте requestId, userId для трассировки
2. **Структурированные данные** - передавайте объекты, а не строки
3. **Правильные уровни**:
   - `error` - ошибки, требующие внимания
   - `warn` - предупреждения
   - `info` - важные события (запросы, ответы)
   - `debug` - отладочная информация
   - `verbose` - детальная информация

4. **Не логируйте чувствительные данные** - пароли, токены, персональные данные

## Примеры

### Логирование запроса

```typescript
const requestLogger = logger.child({ requestId: uuidv4() });
requestLogger.info('Incoming request', {
  method: req.method,
  url: req.url,
  ip: req.ip,
});
```

### Логирование ошибки

```typescript
logger.error('Database error', {
  error: error.message,
  stack: error.stack,
  query: 'SELECT * FROM points',
});
```

### Логирование с метриками

```typescript
logger.info('Optimization completed', {
  requestId: 'req-123',
  duration: 1500,
  routesCount: 5,
  pointsCount: 20,
});
```

