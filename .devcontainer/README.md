# Dev Container для Cargo Cult

## Описание

Конфигурация Dev Container для разработки микросервисов Cargo Cult в изолированной среде.

## Требования

- Visual Studio Code
- Расширение "Dev Containers" (ms-vscode-remote.remote-containers)
- Docker и Docker Compose

## Использование

1. Откройте проект в VS Code
2. Нажмите `F1` или `Ctrl+Shift+P`
3. Выберите "Dev Containers: Reopen in Container"
4. Дождитесь создания и запуска контейнера
5. После запуска контейнера, запустите сервисы отдельно:
   ```bash
   docker-compose up -d
   ```

## Что включено

### Сервисы
- Все микросервисы (API Gateway, Route Optimization, Delivery Points, Vehicles, Routing, ML Service)
- Redis для кэширования
- RabbitMQ для очередей
- Prometheus для метрик (опционально)
- Grafana для визуализации (опционально)

### Инструменты разработки
- Node.js 20
- Python 3.10
- TypeScript
- ESLint
- Prettier
- Docker-in-Docker

### Расширения VS Code
- ESLint
- Prettier
- TypeScript
- Python
- Docker
- Prometheus
- Grafana

## Порты

- `3000` - API Gateway
- `3001` - Delivery Points Service
- `3002` - Vehicles Service
- `3003` - Route Optimization Service
- `3004` - Routing Service
- `8008` - ML Service
- `6379` - Redis
- `5672` - RabbitMQ
- `15672` - RabbitMQ Management UI
- `9090` - Prometheus
- `3001` - Grafana

## Команды

После открытия в контейнере доступны команды:

```bash
# Запуск всех сервисов
docker-compose up -d

# Запуск только инфраструктуры (Redis, RabbitMQ)
docker-compose up -d redis rabbitmq

# Просмотр логов
docker-compose logs -f api-gateway

# Остановка сервисов
docker-compose down

# Пересборка и запуск
docker-compose up -d --build
```

## Структура

```
/workspace
├── services/          # Микросервисы
├── shared/            # Общие модули
├── ml_service/        # ML сервис
├── src/               # Фронтенд
├── docker-compose.yml # Основной compose
└── ...
```

## Переменные окружения

Автоматически настроены:
- `NODE_ENV=development`
- `LOG_LEVEL=debug`
- `REDIS_URL=redis://redis:6379`
- `RABBITMQ_URL=amqp://cargo:cargo123@rabbitmq:5672`
- URLs всех сервисов

## Troubleshooting

### Контейнер не запускается
1. Проверьте, что Docker запущен
2. Убедитесь, что порты не заняты
3. Проверьте логи: `docker-compose logs`

### Зависимости не установлены
Выполните вручную:
```bash
npm install
cd services/api-gateway && npm install
# и т.д. для каждого сервиса
```

### Проблемы с сетью
Убедитесь, что все сервисы в одной сети `cargo-network`:
```bash
docker network ls
docker network inspect cargo-network
```


