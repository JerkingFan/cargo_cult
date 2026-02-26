# Redis конфигурация

## Описание

Redis используется в проекте Cargo Cult для:
- Кэширования результатов оптимизации маршрутов
- Кэширования матриц расстояний
- Кэширования OSRM маршрутов
- Сессий пользователей
- Rate limiting

## Конфигурация

Файл конфигурации: `docker/redis/redis.conf`

### Основные настройки:

- **Порт**: 6379
- **Максимальная память**: 256MB
- **Политика вытеснения**: allkeys-lru (Least Recently Used)
- **Персистентность**: RDB + AOF
- **Логирование**: notice level

## Использование

### Подключение

```typescript
import { redisCache } from '@/shared/redis-client';

// Установить значение с TTL (1 час)
await redisCache.set('key', { data: 'value' }, 3600);

// Получить значение
const value = await redisCache.get('key');

// Проверить существование
const exists = await redisCache.exists('key');

// Удалить
await redisCache.delete('key');
```

### Кэширование результатов оптимизации

```typescript
import { generateRouteOptimizationKey, redisCache } from '@/shared/redis-client';

// Генерация ключа
const cacheKey = generateRouteOptimizationKey(
  pointsHash,
  vehiclesHash,
  settingsHash
);

// Проверка кэша
const cached = await redisCache.get(cacheKey);
if (cached) {
  return cached;
}

// Выполнение оптимизации
const routes = await optimizeRoutes(points, vehicles, settings);

// Сохранение в кэш (1 час)
await redisCache.set(cacheKey, routes, 3600);
```

### Rate Limiting

```typescript
import { checkRateLimit } from '@/shared/redis-client';

const result = await checkRateLimit('user:123', 10, 60); // 10 запросов в минуту

if (!result.allowed) {
  throw new Error('Rate limit exceeded');
}
```

## Тестирование

### Через Docker

```bash
# Подключиться к Redis CLI
docker exec -it cargo-redis redis-cli

# Выполнить команды
PING
SET test "value"
GET test
KEYS *
INFO memory
```

### Через Node.js скрипт

```bash
# Установить зависимости (если нужно)
npm install redis

# Запустить тест
node scripts/test-redis.js
```

## Мониторинг

### Проверка статуса

```bash
# Health check
docker exec cargo-redis redis-cli ping

# Информация о памяти
docker exec cargo-redis redis-cli INFO memory

# Количество ключей
docker exec cargo-redis redis-cli DBSIZE

# Статистика
docker exec cargo-redis redis-cli INFO stats
```

### Просмотр логов

```bash
docker-compose logs -f redis
```

## Производительность

### Рекомендации:

1. **Используйте TTL** для автоматической очистки устаревших данных
2. **Группируйте ключи** по префиксам для удобства управления
3. **Мониторьте память** через `INFO memory`
4. **Используйте pipeline** для множественных операций

### Пример pipeline:

```typescript
const client = await getRedisClient();
const pipeline = client.multi();
pipeline.set('key1', 'value1');
pipeline.set('key2', 'value2');
pipeline.get('key1');
const results = await pipeline.exec();
```

## Безопасность

### Для production:

1. **Включите пароль** в `redis.conf`:
   ```
   requirepass your_strong_password_here
   ```

2. **Ограничьте доступ** через firewall
3. **Используйте SSL/TLS** для удаленных подключений
4. **Переименуйте опасные команды**:
   ```
   rename-command FLUSHDB ""
   rename-command FLUSHALL ""
   ```

## Troubleshooting

### Redis не запускается

```bash
# Проверьте логи
docker-compose logs redis

# Проверьте конфигурацию
docker exec cargo-redis redis-cli CONFIG GET "*"

# Проверьте права на файл конфигурации
ls -la docker/redis/redis.conf
```

### Проблемы с памятью

```bash
# Проверьте использование памяти
docker exec cargo-redis redis-cli INFO memory

# Очистите кэш (осторожно!)
docker exec cargo-redis redis-cli FLUSHALL
```

### Проблемы с подключением

```bash
# Проверьте, что Redis слушает на правильном порту
docker exec cargo-redis redis-cli CONFIG GET port

# Проверьте сеть
docker network inspect cargo_cargo-network
```

