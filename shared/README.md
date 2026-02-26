# Shared utilities

Общие утилиты для микросервисов Cargo Cult.

## Redis Client

Клиент для работы с Redis кэшем.

### Установка

```bash
npm install redis
```

### Использование

```typescript
import { redisCache, checkRateLimit } from '@/shared/redis-client';

// Кэширование
await redisCache.set('key', { data: 'value' }, 3600);
const value = await redisCache.get('key');

// Rate limiting
const result = await checkRateLimit('user:123', 10, 60);
```

Подробнее: `REDIS_SETUP.md`

