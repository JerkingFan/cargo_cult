# План миграции на микросервисную архитектуру

## Текущая архитектура

### Состояние проекта:
- **Фронтенд**: React/Vite/TypeScript SPA приложение
- **ML сервис**: Python/FastAPI (отдельный сервис)
- **База данных**: Supabase (PostgreSQL)
- **Маршрутизация**: OSRM (локальный или публичный)
- **Нет backend сервера**: фронтенд напрямую работает с Supabase и ML сервисом

### Проблемы текущей архитектуры:
1. Вся бизнес-логика на фронтенде (оптимизация маршрутов выполняется в браузере)
2. Нет централизованного API
3. Нет очередей для асинхронных задач
4. Нет кэширования
5. Сложно масштабировать
6. Нет документации API

---

## Целевая микросервисная архитектура

### Сервисы:
1. **API Gateway** (Node.js/Express) - единая точка входа
2. **Route Optimization Service** (Node.js/Express) - оптимизация маршрутов
3. **Delivery Points Service** (Node.js/Express) - управление точками доставки
4. **Vehicles Service** (Node.js/Express) - управление транспортными средствами
5. **ML Service** (Python/FastAPI) - уже существует, нужно доработать
6. **Routing Service** (Node.js/Express) - интеграция с OSRM
7. **Frontend** (React/Vite) - только UI

### Инфраструктура:
- **Docker** - контейнеризация всех сервисов
- **Docker Compose** - оркестрация
- **Redis** - кэширование и сессии
- **RabbitMQ** - очереди для асинхронных задач
- **Swagger/OpenAPI** - документация API
- **Nginx** - reverse proxy и статика

---

## Этап 1: Подготовка инфраструктуры (Docker, Redis, RabbitMQ)

### 1.1. Создание Docker-инфраструктуры

**Структура:**
```
CARGOCULT/
├── docker-compose.yml          # Основной compose файл
├── docker/
│   ├── nginx/
│   │   └── nginx.conf          # Конфигурация Nginx
│   ├── redis/
│   │   └── redis.conf          # Конфигурация Redis
│   └── rabbitmq/
│       └── rabbitmq.conf       # Конфигурация RabbitMQ
├── services/
│   ├── api-gateway/
│   ├── route-optimization/
│   ├── delivery-points/
│   ├── vehicles/
│   ├── routing/
│   └── ml-service/            # Существующий сервис
└── frontend/                   # Существующий фронтенд
```

**docker-compose.yml:**
```yaml
version: '3.8'

services:
  # Redis для кэширования
  redis:
    image: redis:7-alpine
    container_name: cargo-redis
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data
      - ./docker/redis/redis.conf:/usr/local/etc/redis/redis.conf
    command: redis-server /usr/local/etc/redis/redis.conf
    networks:
      - cargo-network

  # RabbitMQ для очередей
  rabbitmq:
    image: rabbitmq:3-management-alpine
    container_name: cargo-rabbitmq
    ports:
      - "5672:5672"
      - "15672:15672"  # Management UI
    environment:
      RABBITMQ_DEFAULT_USER: cargo
      RABBITMQ_DEFAULT_PASS: cargo123
    volumes:
      - rabbitmq-data:/var/lib/rabbitmq
      - ./docker/rabbitmq/rabbitmq.conf:/etc/rabbitmq/rabbitmq.conf
    networks:
      - cargo-network

  # PostgreSQL (если нужна локальная БД, иначе используем Supabase)
  postgres:
    image: postgres:15-alpine
    container_name: cargo-postgres
    ports:
      - "5432:5432"
    environment:
      POSTGRES_DB: cargo
      POSTGRES_USER: cargo
      POSTGRES_PASSWORD: cargo123
    volumes:
      - postgres-data:/var/lib/postgresql/data
    networks:
      - cargo-network
    profiles:
      - local-db  # Опционально, если не используем Supabase

  # Nginx как reverse proxy
  nginx:
    image: nginx:alpine
    container_name: cargo-nginx
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./docker/nginx/nginx.conf:/etc/nginx/nginx.conf
      - ./frontend/dist:/usr/share/nginx/html
    depends_on:
      - api-gateway
    networks:
      - cargo-network

networks:
  cargo-network:
    driver: bridge

volumes:
  redis-data:
  rabbitmq-data:
  postgres-data:
```

### 1.2. Настройка Redis

**docker/redis/redis.conf:**
```conf
# Кэширование
maxmemory 256mb
maxmemory-policy allkeys-lru

# Персистентность (опционально)
save 900 1
save 300 10
save 60 10000

# Логирование
loglevel notice
```

**Использование:**
- Кэширование результатов оптимизации маршрутов
- Кэширование матриц расстояний
- Сессии пользователей
- Rate limiting

### 1.3. Настройка RabbitMQ

**docker/rabbitmq/rabbitmq.conf:**
```conf
# Управление памятью
vm_memory_high_watermark.relative = 0.4

# Логирование
log.console = true
log.console.level = info

# Плагины
management.tcp.port = 15672
```

**Очереди:**
- `route.optimization` - задачи оптимизации маршрутов
- `route.calculation` - расчет маршрутов через OSRM
- `ml.predictions` - ML предсказания
- `notifications` - уведомления

---

## Этап 2: Создание микросервисов

### 2.1. API Gateway Service

**Назначение:** Единая точка входа для всех запросов

**Технологии:** Node.js/Express, Swagger

**Функции:**
- Маршрутизация запросов к микросервисам
- Аутентификация и авторизация
- Rate limiting (через Redis)
- Логирование запросов
- Swagger документация

**Структура:**
```
services/api-gateway/
├── src/
│   ├── index.ts
│   ├── routes/
│   │   ├── delivery-points.ts
│   │   ├── vehicles.ts
│   │   ├── routes.ts
│   │   └── optimization.ts
│   ├── middleware/
│   │   ├── auth.ts
│   │   ├── rateLimit.ts
│   │   └── logger.ts
│   ├── swagger/
│   │   └── swagger.ts
│   └── config/
│       └── services.ts
├── Dockerfile
└── package.json
```

**Dockerfile:**
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

### 2.2. Route Optimization Service

**Назначение:** Оптимизация маршрутов доставки

**Технологии:** Node.js/Express, TypeScript

**Функции:**
- Clarke-Wright Savings Algorithm
- Large Neighborhood Search
- Tabu Search
- Интеграция с RabbitMQ для асинхронных задач
- Кэширование через Redis

**Структура:**
```
services/route-optimization/
├── src/
│   ├── index.ts
│   ├── controllers/
│   │   └── optimization.controller.ts
│   ├── services/
│   │   ├── optimization.service.ts
│   │   ├── clarke-wright.service.ts
│   │   ├── lns.service.ts
│   │   └── tabu-search.service.ts
│   ├── queue/
│   │   └── optimization.queue.ts
│   ├── cache/
│   │   └── redis.cache.ts
│   └── types/
│       └── optimization.types.ts
├── Dockerfile
└── package.json
```

**Интеграция с RabbitMQ:**
```typescript
// Публикация задачи оптимизации
await channel.sendToQueue('route.optimization', Buffer.from(JSON.stringify({
  points: deliveryPoints,
  vehicles: vehicles,
  settings: settings,
  requestId: requestId
})));

// Подписка на результаты
await channel.consume('route.optimization.results', (msg) => {
  const result = JSON.parse(msg.content.toString());
  // Отправка результата через WebSocket или сохранение в Redis
});
```

### 2.3. Delivery Points Service

**Назначение:** CRUD операции для точек доставки

**Технологии:** Node.js/Express, Supabase Client

**Функции:**
- Создание/чтение/обновление/удаление точек
- Валидация данных
- Кэширование через Redis

**Структура:**
```
services/delivery-points/
├── src/
│   ├── index.ts
│   ├── controllers/
│   │   └── delivery-points.controller.ts
│   ├── services/
│   │   └── delivery-points.service.ts
│   ├── validators/
│   │   └── delivery-points.validator.ts
│   └── cache/
│       └── redis.cache.ts
├── Dockerfile
└── package.json
```

### 2.4. Vehicles Service

**Назначение:** CRUD операции для транспортных средств

**Технологии:** Node.js/Express, Supabase Client

**Структура:** Аналогично Delivery Points Service

### 2.5. Routing Service

**Назначение:** Интеграция с OSRM для расчета маршрутов

**Технологии:** Node.js/Express

**Функции:**
- Проксирование запросов к OSRM
- Кэширование маршрутов в Redis
- Обработка ошибок и fallback

**Структура:**
```
services/routing/
├── src/
│   ├── index.ts
│   ├── controllers/
│   │   └── routing.controller.ts
│   ├── services/
│   │   ├── osrm.service.ts
│   │   └── cache.service.ts
│   └── config/
│       └── osrm.config.ts
├── Dockerfile
└── package.json
```

### 2.6. ML Service (доработка существующего)

**Назначение:** ML предсказания (уже существует)

**Доработки:**
- Добавить Swagger документацию
- Интеграция с RabbitMQ для асинхронных предсказаний
- Кэширование результатов в Redis
- Health checks

**Структура:**
```
ml_service/
├── app/
│   ├── main.py              # Добавить Swagger
│   ├── queue/
│   │   └── ml_queue.py      # Интеграция с RabbitMQ
│   └── cache/
│       └── redis_cache.py   # Кэширование
├── Dockerfile
└── requirements.txt
```

---

## Этап 3: Интеграция Swagger/OpenAPI

### 3.1. Swagger для API Gateway

**Установка:**
```bash
npm install swagger-ui-express swagger-jsdoc
```

**Конфигурация:**
```typescript
import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';

const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Cargo Cult API',
      version: '1.0.0',
      description: 'API для оптимизации маршрутов доставки',
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Development server',
      },
    ],
  },
  apis: ['./src/routes/*.ts'],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
```

### 3.2. Swagger для ML Service (FastAPI)

**FastAPI уже имеет встроенный Swagger:**
```python
from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

app = FastAPI(
    title="ML Route Optimization Service",
    version="1.0.0",
    description="ML предсказания для оптимизации маршрутов",
    docs_url="/api-docs",
    redoc_url="/redoc"
)
```

### 3.3. Единая документация

**Создать агрегированную документацию:**
- API Gateway собирает схемы всех сервисов
- Единая точка доступа: `/api-docs`
- Автоматическое обновление при изменениях

---

## Этап 4: Миграция бизнес-логики

### 4.1. Перенос оптимизации маршрутов

**Текущее состояние:** Вся логика в `src/utils/routeOptimization.ts`

**Миграция:**
1. Скопировать алгоритмы в Route Optimization Service
2. Адаптировать под серверную среду (без браузерных API)
3. Добавить асинхронную обработку через RabbitMQ
4. Добавить кэширование через Redis

**Пример миграции:**
```typescript
// services/route-optimization/src/services/optimization.service.ts
import { DeliveryPoint, Vehicle, OptimizationSettings } from '../types';
import { clarkeWrightSavings } from './clarke-wright.service';
import { largeNeighborhoodSearch } from './lns.service';
import { redisCache } from '../cache/redis.cache';

export class OptimizationService {
  async optimizeRoutes(
    points: DeliveryPoint[],
    vehicles: Vehicle[],
    settings: OptimizationSettings
  ): Promise<Route[]> {
    // Проверка кэша
    const cacheKey = this.generateCacheKey(points, vehicles, settings);
    const cached = await redisCache.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Выполнение оптимизации
    const routes = await this.executeOptimization(points, vehicles, settings);

    // Сохранение в кэш
    await redisCache.set(cacheKey, JSON.stringify(routes), 3600); // 1 час

    return routes;
  }

  private async executeOptimization(
    points: DeliveryPoint[],
    vehicles: Vehicle[],
    settings: OptimizationSettings
  ): Promise<Route[]> {
    // Clarke-Wright
    let solution = clarkeWrightSavings(points, vehicles, settings);

    // LNS
    if (settings.useLNS) {
      solution = largeNeighborhoodSearch(solution, points, vehicles, settings);
    }

    return solution;
  }
}
```

### 4.2. Асинхронная обработка

**Для длительных операций использовать RabbitMQ:**
```typescript
// Публикация задачи
await channel.sendToQueue('route.optimization', {
  points,
  vehicles,
  settings,
  requestId: uuid()
});

// Результат через WebSocket или polling
```

---

## Этап 5: Обновление фронтенда

### 5.1. Интеграция с API Gateway

**Замена прямых вызовов Supabase на API Gateway:**
```typescript
// Было:
import { supabase } from '@/lib/supabase';
await supabase.from('delivery_points').select('*');

// Стало:
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
await fetch(`${API_BASE_URL}/api/delivery-points`);
```

### 5.2. Удаление бизнес-логики

**Удалить из фронтенда:**
- `src/utils/routeOptimization.ts` - перенесено в сервис
- `src/utils/routing.ts` - использовать Routing Service
- Прямые вызовы Supabase - через API Gateway

**Оставить:**
- UI компоненты
- Состояние приложения (Zustand)
- Валидацию форм

---

## Этап 6: Развертывание и тестирование

### 6.1. Docker Compose для разработки

**Полный docker-compose.yml:**
```yaml
version: '3.8'

services:
  # Инфраструктура
  redis:
    # ... (см. выше)
  
  rabbitmq:
    # ... (см. выше)

  # Микросервисы
  api-gateway:
    build: ./services/api-gateway
    ports:
      - "3000:3000"
    environment:
      - REDIS_URL=redis://redis:6379
      - RABBITMQ_URL=amqp://cargo:cargo123@rabbitmq:5672
    depends_on:
      - redis
      - rabbitmq
    networks:
      - cargo-network

  route-optimization:
    build: ./services/route-optimization
    environment:
      - REDIS_URL=redis://redis:6379
      - RABBITMQ_URL=amqp://cargo:cargo123@rabbitmq:5672
    depends_on:
      - redis
      - rabbitmq
    networks:
      - cargo-network

  delivery-points:
    build: ./services/delivery-points
    environment:
      - SUPABASE_URL=${SUPABASE_URL}
      - SUPABASE_KEY=${SUPABASE_KEY}
      - REDIS_URL=redis://redis:6379
    depends_on:
      - redis
    networks:
      - cargo-network

  vehicles:
    build: ./services/vehicles
    # ... аналогично delivery-points

  routing:
    build: ./services/routing
    environment:
      - OSRM_URL=http://osrm:5000
      - REDIS_URL=redis://redis:6379
    depends_on:
      - redis
    networks:
      - cargo-network

  ml-service:
    build: ./ml_service
    ports:
      - "8008:8008"
    environment:
      - REDIS_URL=redis://redis:6379
      - RABBITMQ_URL=amqp://cargo:cargo123@rabbitmq:5672
    depends_on:
      - redis
      - rabbitmq
    networks:
      - cargo-network

  nginx:
    # ... (см. выше)

networks:
  cargo-network:
    driver: bridge

volumes:
  redis-data:
  rabbitmq-data:
```

### 6.2. Тестирование

**План тестирования:**
1. Unit тесты для каждого сервиса
2. Integration тесты для взаимодействия сервисов
3. E2E тесты для полного flow
4. Нагрузочное тестирование

---

## Этап 7: Мониторинг и логирование

### 7.1. Логирование

**Использовать централизованное логирование:**
- Winston для Node.js сервисов
- ELK Stack или Loki для агрегации
- Структурированные логи (JSON)

### 7.2. Мониторинг

**Метрики:**
- Prometheus для сбора метрик
- Grafana для визуализации
- Health checks для каждого сервиса

---

## Порядок выполнения миграции

### Фаза 1: Инфраструктура (1-2 недели)
1. ✅ Настройка Docker и Docker Compose
2. ✅ Развертывание Redis
3. ✅ Развертывание RabbitMQ
4. ✅ Настройка Nginx

### Фаза 2: Базовые сервисы (2-3 недели)
1. ✅ API Gateway с Swagger
2. ✅ Delivery Points Service
3. ✅ Vehicles Service
4. ✅ Routing Service

### Фаза 3: Оптимизация (2-3 недели)
1. ✅ Route Optimization Service
2. ✅ Интеграция с RabbitMQ
3. ✅ Кэширование через Redis

### Фаза 4: ML Service (1 неделя)
1. ✅ Добавление Swagger
2. ✅ Интеграция с RabbitMQ
3. ✅ Кэширование

### Фаза 5: Фронтенд (1-2 недели)
1. ✅ Интеграция с API Gateway
2. ✅ Удаление бизнес-логики
3. ✅ Обновление UI

### Фаза 6: Тестирование и деплой (1-2 недели)
1. ✅ Тестирование всех сервисов
2. ✅ Нагрузочное тестирование
3. ✅ Деплой в production

**Общее время: 8-13 недель**

---

## Преимущества новой архитектуры

1. **Масштабируемость**: Каждый сервис можно масштабировать независимо
2. **Надежность**: Изоляция ошибок, fallback механизмы
3. **Производительность**: Кэширование, асинхронная обработка
4. **Документация**: Swagger для всех API
5. **Разработка**: Независимая разработка сервисов
6. **Тестирование**: Легче тестировать изолированные сервисы
7. **Деплой**: Независимый деплой сервисов

---

## Риски и митигация

### Риски:
1. **Сложность**: Больше компонентов для управления
2. **Производительность сети**: Задержки между сервисами
3. **Отладка**: Сложнее отлаживать распределенную систему

### Митигация:
1. Использовать Docker Compose для локальной разработки
2. Кэширование для снижения задержек
3. Централизованное логирование и мониторинг
4. Постепенная миграция (не все сразу)

---

## Дополнительные рекомендации

1. **Service Mesh**: Рассмотреть Istio или Linkerd для production
2. **API Gateway**: Рассмотреть Kong или Traefik вместо самописного
3. **База данных**: Рассмотреть миграцию с Supabase на собственный PostgreSQL
4. **CI/CD**: Настроить автоматический деплой через GitHub Actions/GitLab CI
5. **Kubernetes**: Для production использовать Kubernetes вместо Docker Compose

