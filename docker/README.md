# Docker инфраструктура

## Описание

Эта директория содержит конфигурационные файлы для Docker инфраструктуры проекта Cargo Cult.

## Структура

```
docker/
├── nginx/
│   └── nginx.conf          # Конфигурация Nginx reverse proxy
├── redis/
│   └── redis.conf          # Конфигурация Redis
└── rabbitmq/
    └── rabbitmq.conf       # Конфигурация RabbitMQ
```

## Запуск инфраструктуры

### 1. Создайте файл .env

Скопируйте `.env.example` в `.env` и заполните необходимые переменные:

```bash
cp .env.example .env
```

### 2. Запустите инфраструктуру

```bash
# Запуск всех сервисов инфраструктуры
docker-compose up -d

# Или только Redis и RabbitMQ
docker-compose up -d redis rabbitmq
```

### 3. Проверка работы

**Redis:**
```bash
docker exec -it cargo-redis redis-cli ping
# Должен вернуть: PONG
```

**RabbitMQ:**
- Management UI: http://localhost:15672
- Логин: `cargo`
- Пароль: `cargo123`

**Проверка через curl:**
```bash
curl -u cargo:cargo123 http://localhost:15672/api/overview
```

## Сервисы

### Redis (порт 6379)
- Кэширование результатов оптимизации
- Кэширование матриц расстояний
- Сессии пользователей
- Rate limiting

### RabbitMQ (порт 5672, Management UI 15672)
- Очереди для асинхронных задач
- Очередь оптимизации маршрутов: `route.optimization`
- Очередь расчета маршрутов: `route.calculation`
- Очередь ML предсказаний: `ml.predictions`

### PostgreSQL (порт 5432, опционально)
- Локальная база данных (если не используете Supabase)
- Запускается только с профилем `local-db`:
  ```bash
  docker-compose --profile local-db up -d postgres
  ```

### Nginx (порт 80)
- Reverse proxy для всех сервисов
- Статическая раздача фронтенда
- Rate limiting
- Gzip compression

## Полезные команды

```bash
# Просмотр логов
docker-compose logs -f redis
docker-compose logs -f rabbitmq

# Остановка всех сервисов
docker-compose down

# Остановка с удалением volumes
docker-compose down -v

# Перезапуск сервиса
docker-compose restart redis

# Просмотр статуса
docker-compose ps
```

## Настройка Redis

Конфигурация находится в `docker/redis/redis.conf`:
- Максимальная память: 256MB
- Политика вытеснения: allkeys-lru
- Персистентность: RDB + AOF

## Настройка RabbitMQ

Конфигурация находится в `docker/rabbitmq/rabbitmq.conf`:
- Управление памятью: 40% от доступной
- Management UI включен на порту 15672

## Troubleshooting

### Redis не запускается
```bash
# Проверьте логи
docker-compose logs redis

# Проверьте права на файл конфигурации
ls -la docker/redis/redis.conf
```

### RabbitMQ не запускается
```bash
# Проверьте логи
docker-compose logs rabbitmq

# Проверьте, не занят ли порт 5672
netstat -an | grep 5672
```

### Nginx не проксирует запросы
- Убедитесь, что сервисы запущены и доступны
- Проверьте конфигурацию nginx.conf
- Проверьте логи: `docker-compose logs nginx`

