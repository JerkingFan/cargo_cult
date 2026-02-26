# API Gateway Service

Единая точка входа для всех запросов к микросервисам Cargo Cult.

## Функции

- Маршрутизация запросов к микросервисам
- Аутентификация и авторизация
- Rate limiting (через Redis)
- Логирование запросов
- Swagger документация

## Запуск

### Локально

```bash
npm install
npm run dev
```

### Docker

```bash
docker-compose up -d api-gateway
```

## Endpoints

- `GET /health` - Health check
- `GET /api-docs` - Swagger документация
- `GET /api/delivery-points` - Точки доставки
- `GET /api/vehicles` - Транспортные средства
- `POST /api/optimization` - Оптимизация маршрутов

## Переменные окружения

См. `.env.example`

