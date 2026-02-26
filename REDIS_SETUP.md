# Настройка Redis для Cargo Cult

## ✅ Что настроено

1. **Конфигурация Redis** (`docker/redis/redis.conf`)
   - Оптимизированные настройки памяти
   - Персистентность (RDB + AOF)
   - Готовность к production

2. **Redis клиент** (`shared/redis-client.ts` и `.js`)
   - TypeScript и JavaScript версии
   - Удобные методы для работы с кэшем
   - Rate limiting
   - Автоматическое переподключение

3. **Утилиты**
   - Скрипт тестирования (`scripts/test-redis.js`)
   - Документация (`docker/redis/README.md`)

## 🚀 Быстрый старт

### 1. Запустите Redis

```bash
docker-compose up -d redis
```

### 2. Проверьте работу

```bash
# Через Docker
docker exec -it cargo-redis redis-cli ping
# Должен вернуть: PONG

# Через скрипт (требует установки redis пакета)
npm install redis
node scripts/test-redis.js
```

### 3. Используйте в коде

**TypeScript:**
```typescript
import { redisCache } from '@/shared/redis-client';

// Кэширование
await redisCache.set('key', { data: 'value' }, 3600);
const value = await redisCache.get('key');
```

**JavaScript:**
```javascript
const { redisCache } = require('./shared/redis-client');

await redisCache.set('key', { data: 'value' }, 3600);
const value = await redisCache.get('key');
```

## 📋 Основные возможности

### Кэширование

```typescript
// Простое кэширование
await redisCache.set('user:123', userData, 3600); // TTL 1 час
const user = await redisCache.get('user:123');

// Кэширование результатов оптимизации
const cacheKey = generateRouteOptimizationKey(pointsHash, vehiclesHash, settingsHash);
const cached = await redisCache.get(cacheKey);
if (!cached) {
  const routes = await optimizeRoutes(...);
  await redisCache.set(cacheKey, routes, 3600);
}
```

### Rate Limiting

```typescript
import { checkRateLimit } from '@/shared/redis-client';

const result = await checkRateLimit('api:user:123', 10, 60);
// 10 запросов в минуту

if (!result.allowed) {
  throw new Error(`Rate limit exceeded. Try again in ${Math.ceil((result.resetAt - Date.now()) / 1000)}s`);
}
```

### Управление ключами

```typescript
// Проверка существования
const exists = await redisCache.exists('key');

// Установка TTL
await redisCache.expire('key', 3600);

// Получение TTL
const ttl = await redisCache.ttl('key');

// Поиск ключей
const keys = await redisCache.keys('route:*');

// Удаление
await redisCache.delete('key');
await redisCache.deleteMany(['key1', 'key2']);
```

## 🔧 Конфигурация

### Переменные окружения

```env
REDIS_URL=redis://redis:6379
```

### Настройки в redis.conf

- **maxmemory**: 256mb
- **maxmemory-policy**: allkeys-lru
- **appendonly**: yes (AOF включен)
- **appendfsync**: everysec

## 📊 Мониторинг

### Через Redis CLI

```bash
# Подключиться
docker exec -it cargo-redis redis-cli

# Команды
INFO memory      # Информация о памяти
INFO stats       # Статистика
DBSIZE           # Количество ключей
KEYS *           # Все ключи (осторожно в production!)
MONITOR          # Мониторинг команд в реальном времени
```

### Через код

```typescript
const client = await getRedisClient();
const info = await client.info('memory');
const stats = await client.info('stats');
```

## 🎯 Примеры использования

### Кэширование матрицы расстояний

```typescript
import { generateDistanceMatrixKey, redisCache } from '@/shared/redis-client';

async function getDistanceMatrix(points: DeliveryPoint[]) {
  const pointsHash = hashPoints(points);
  const cacheKey = generateDistanceMatrixKey(pointsHash);
  
  // Проверка кэша
  const cached = await redisCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  
  // Вычисление матрицы
  const matrix = await calculateDistanceMatrix(points);
  
  // Сохранение в кэш (6 часов)
  await redisCache.set(cacheKey, matrix, 21600);
  
  return matrix;
}
```

### Кэширование OSRM маршрутов

```typescript
import { generateOSRMRouteKey, redisCache } from '@/shared/redis-client';

async function getOSRMRoute(from: [number, number], to: [number, number]) {
  const cacheKey = generateOSRMRouteKey(from, to);
  
  const cached = await redisCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  
  const route = await fetchOSRMRoute(from, to);
  
  // Кэшируем на 24 часа (маршруты редко меняются)
  await redisCache.set(cacheKey, route, 86400);
  
  return route;
}
```

## 🔒 Безопасность

### Для production:

1. Включите пароль в `docker/redis/redis.conf`:
   ```
   requirepass your_strong_password_here
   ```

2. Обновите переменную окружения:
   ```env
   REDIS_URL=redis://:your_strong_password_here@redis:6379
   ```

3. Ограничьте доступ через firewall

## 📚 Дополнительная информация

- [Redis документация](https://redis.io/docs/)
- [Node.js Redis клиент](https://github.com/redis/node-redis)
- Подробная документация: `docker/redis/README.md`

