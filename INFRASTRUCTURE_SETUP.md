# Настройка Docker инфраструктуры

## ✅ Что создано

1. **docker-compose.yml** - основной файл для запуска инфраструктуры
2. **docker/redis/redis.conf** - конфигурация Redis
3. **docker/rabbitmq/rabbitmq.conf** - конфигурация RabbitMQ
4. **docker/nginx/nginx.conf** - конфигурация Nginx reverse proxy
5. **.env.example** - пример переменных окружения
6. **Скрипты запуска** - `scripts/start-infrastructure.sh` и `.bat`

## 🚀 Быстрый старт

### Windows

```powershell
# 1. Создайте файл .env (если его нет)
if (-not (Test-Path .env)) { Copy-Item .env.example .env }

# 2. Запустите инфраструктуру
docker-compose up -d redis rabbitmq

# 3. Проверьте статус
docker-compose ps
```

Или используйте скрипт:
```powershell
.\scripts\start-infrastructure.bat
```

### Linux/Mac

```bash
# 1. Создайте файл .env (если его нет)
cp .env.example .env

# 2. Сделайте скрипт исполняемым
chmod +x scripts/start-infrastructure.sh

# 3. Запустите инфраструктуру
./scripts/start-infrastructure.sh
```

Или вручную:
```bash
docker-compose up -d redis rabbitmq
```

## 🔍 Проверка работы

### Redis

```bash
# Проверка через Docker
docker exec -it cargo-redis redis-cli ping
# Должен вернуть: PONG

# Или через redis-cli (если установлен локально)
redis-cli -h localhost -p 6379 ping
```

### RabbitMQ

1. Откройте в браузере: http://localhost:15672
2. Логин: `cargo`
3. Пароль: `cargo123`

Или через curl:
```bash
curl -u cargo:cargo123 http://localhost:15672/api/overview
```

### Просмотр логов

```bash
# Все сервисы
docker-compose logs -f

# Конкретный сервис
docker-compose logs -f redis
docker-compose logs -f rabbitmq
```

## 📋 Сервисы инфраструктуры

| Сервис | Порт | Описание |
|--------|------|----------|
| Redis | 6379 | Кэширование данных |
| RabbitMQ | 5672 | Очереди сообщений |
| RabbitMQ Management | 15672 | Web UI для управления |
| Nginx | 80 | Reverse proxy (пока не используется) |
| PostgreSQL | 5432 | Локальная БД (опционально) |

## 🔧 Настройка

### Переменные окружения

Скопируйте `.env.example` в `.env` и заполните:

```env
# Обязательные
SUPABASE_URL=your_supabase_url
SUPABASE_KEY=your_supabase_key

# Redis (по умолчанию)
REDIS_URL=redis://redis:6379

# RabbitMQ (по умолчанию)
RABBITMQ_URL=amqp://cargo:cargo123@rabbitmq:5672
```

### Redis конфигурация

Файл: `docker/redis/redis.conf`
- Максимальная память: 256MB
- Политика вытеснения: allkeys-lru
- Персистентность: RDB + AOF

### RabbitMQ конфигурация

Файл: `docker/rabbitmq/rabbitmq.conf`
- Управление памятью: 40% от доступной
- Management UI включен

## 🛠️ Полезные команды

```bash
# Запуск всех сервисов
docker-compose up -d

# Запуск только Redis и RabbitMQ
docker-compose up -d redis rabbitmq

# Остановка всех сервисов
docker-compose down

# Остановка с удалением volumes
docker-compose down -v

# Перезапуск сервиса
docker-compose restart redis

# Просмотр статуса
docker-compose ps

# Просмотр использования ресурсов
docker stats

# Очистка неиспользуемых ресурсов
docker system prune -a
```

## 🐛 Troubleshooting

### Redis не запускается

```bash
# Проверьте логи
docker-compose logs redis

# Проверьте конфигурацию
cat docker/redis/redis.conf

# Попробуйте запустить без конфигурации
docker run -it --rm redis:7-alpine redis-cli ping
```

### RabbitMQ не запускается

```bash
# Проверьте логи
docker-compose logs rabbitmq

# Проверьте, не занят ли порт
netstat -an | grep 5672  # Linux/Mac
netstat -an | findstr 5672  # Windows

# Проверьте права на volumes
docker volume inspect cargo_rabbitmq-data
```

### Проблемы с портами

Если порты заняты, измените их в `docker-compose.yml`:

```yaml
ports:
  - "6380:6379"  # Вместо 6379:6379 для Redis
  - "5673:5672"  # Вместо 5672:5672 для RabbitMQ
```

## 📝 Следующие шаги

После успешного запуска инфраструктуры:

1. ✅ Инфраструктура готова
2. ⏭️ Создание API Gateway сервиса
3. ⏭️ Создание остальных микросервисов
4. ⏭️ Интеграция с фронтендом

## 🔗 Полезные ссылки

- [Docker Compose документация](https://docs.docker.com/compose/)
- [Redis документация](https://redis.io/docs/)
- [RabbitMQ документация](https://www.rabbitmq.com/documentation.html)
- [Nginx документация](https://nginx.org/en/docs/)

