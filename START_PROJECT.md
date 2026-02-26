# 🚀 Инструкция по запуску проекта

Этот проект состоит из нескольких компонентов, которые нужно запустить в определенном порядке.

## 📋 Структура проекта

- **Фронтенд**: React приложение (Vite)
- **Backend**: Микросервисы на Node.js/Express
- **ML Service**: Python сервис для ML-предсказаний
- **Инфраструктура**: Redis, RabbitMQ (через Docker)

## 🔧 Предварительные требования

1. **Node.js** (версия 18 или выше)
2. **Docker Desktop** с интеграцией WSL2
3. **Python** 3.9+ (для ML сервиса)
4. **Переменные окружения** для Supabase

### ⚙️ Настройка Docker Desktop для WSL2

Если вы используете WSL2 (Windows Subsystem for Linux), убедитесь, что:

1. **Docker Desktop запущен** на Windows
2. **Интеграция WSL2 включена**:
   - Откройте Docker Desktop
   - Перейдите в Settings → Resources → WSL Integration
   - Включите интеграцию для вашего WSL дистрибутива (Ubuntu, Debian и т.д.)
   - Нажмите "Apply & Restart"

3. **Проверьте работу Docker**:
   ```bash
   docker --version
   docker compose version
   ```

Если команды не работают, перезапустите терминал WSL2 или выполните:
```bash
# Перезапуск WSL2 (в PowerShell от администратора на Windows)
wsl --shutdown
# Затем снова откройте терминал WSL2
```

## 📝 Шаг 1: Настройка переменных окружения

Создайте файл `.env` в корне проекта со следующим содержимым:

```env
# Supabase (обязательно)
SUPABASE_URL=your_supabase_url_here
SUPABASE_KEY=your_supabase_key_here

# Опционально (если нужно изменить значения по умолчанию)
NODE_ENV=development
REDIS_URL=redis://localhost:6379
RABBITMQ_URL=amqp://cargo:cargo123@localhost:5672
```

## 🐳 Шаг 2: Запуск инфраструктуры (Redis, RabbitMQ)

### Вариант 1: Вручную через Docker Compose (рекомендуется для WSL2)

**Важно**: В WSL2 может потребоваться использовать `sudo` для docker команд:

```bash
# Используйте новую команду (без дефиса) или старую (с дефисом)
sudo docker compose up -d redis rabbitmq
# или
sudo docker-compose up -d redis rabbitmq
```

**Примечание**: Если вы добавили пользователя в группу docker и перезапустили терминал, `sudo` может не понадобиться.

### Вариант 2: Через упрощенный скрипт (для WSL2)

```bash
bash start-infra.sh
```

Или используйте оригинальный скрипт:
```bash
bash scripts/start-infrastructure.sh
```

**Примечание**: В WSL2 может потребоваться использовать `sudo` для docker команд. Скрипт `start-infra.sh` использует sudo автоматически.

### Проверка работы инфраструктуры

- **Redis**: `docker exec cargo-redis redis-cli ping` (должен вернуть `PONG`)
- **RabbitMQ Management UI**: http://localhost:15672
  - Логин: `cargo`
  - Пароль: `cargo123`

## 🔧 Шаг 3: Установка зависимостей

### Установка зависимостей фронтенда и общих модулей

```bash
# В корне проекта
npm install
```

### Установка зависимостей для каждого микросервиса

```bash
# API Gateway
cd services/api-gateway
npm install
cd ../..

# Delivery Points
cd services/delivery-points
npm install
cd ../..

# Vehicles
cd services/vehicles
npm install
cd ../..

# Route Optimization
cd services/route-optimization
npm install
cd ../..

# Routing
cd services/routing
npm install
cd ../..
```

### Установка зависимостей ML сервиса

```bash
cd ml_service
python -m venv .venv

# Linux/Mac
source .venv/bin/activate
pip install -r requirements.txt

# Windows
.venv\Scripts\activate
pip install -r requirements.txt

cd ..
```

## 🚀 Шаг 4: Запуск сервисов

Откройте **отдельные терминалы** для каждого сервиса:

### Терминал 1: API Gateway (порт 3000)
```bash
cd services/api-gateway
npm run dev
```

### Терминал 2: Delivery Points Service (порт 3001)
```bash
cd services/delivery-points
npm run dev
```

### Терминал 3: Vehicles Service (порт 3002)
```bash
cd services/vehicles
npm run dev
```

### Терминал 4: Route Optimization Service (порт 3003)
```bash
cd services/route-optimization
npm run dev
```

### Терминал 5: Routing Service (порт 3004)
```bash
cd services/routing
npm run dev
```

### Терминал 6: ML Service (порт 8008)
```bash
cd ml_service

# Linux/Mac
source .venv/bin/activate
python -m uvicorn app.main:app --host 0.0.0.0 --port 8008 --reload

# Windows
.venv\Scripts\activate
python -m uvicorn app.main:app --host 0.0.0.0 --port 8008 --reload
```

Или используйте готовые скрипты:
- **Linux/Mac**: `./start.sh`
- **Windows**: `start.bat`

### Терминал 7: Фронтенд (порт 5173)
```bash
# В корне проекта
npm run dev
```

## ✅ Проверка работы

После запуска всех сервисов проверьте:

1. **Фронтенд**: http://localhost:5173
2. **API Gateway**: http://localhost:3000
3. **API Gateway Swagger**: http://localhost:3000/api-docs
4. **ML Service**: http://localhost:8008/docs
5. **RabbitMQ Management**: http://localhost:15672

## 🛠️ Альтернативный способ: Запуск через Docker Compose

Если хотите запустить все сервисы через Docker:

```bash
# Запуск всех сервисов (включая инфраструктуру)
docker-compose up -d

# Просмотр логов
docker-compose logs -f

# Остановка
docker-compose down
```

**Примечание**: Для работы через Docker убедитесь, что:
- Все сервисы имеют Dockerfile
- Переменные окружения настроены в `.env`
- Все зависимости установлены в образах

## 📊 Порты сервисов

| Сервис | Порт | Описание |
|--------|------|----------|
| Фронтенд | 5173 | React приложение |
| API Gateway | 3000 | Единая точка входа |
| Delivery Points | 3001 | Управление точками доставки |
| Vehicles | 3002 | Управление транспортом |
| Route Optimization | 3003 | Оптимизация маршрутов |
| Routing | 3004 | Интеграция с OSRM |
| ML Service | 8008 | ML-предсказания |
| Redis | 6379 | Кэширование |
| RabbitMQ | 5672 | Очереди сообщений |
| RabbitMQ Management | 15672 | Web UI |

## 🐛 Решение проблем

### Порт уже занят

Если порт занят, измените его в:
- Для сервисов: переменная окружения `PORT` или в коде
- Для Docker: файл `docker-compose.yml`

### Redis/RabbitMQ не запускаются

```bash
# Проверьте логи
docker-compose logs redis
docker-compose logs rabbitmq

# Перезапустите
docker-compose restart redis rabbitmq
```

### Сервисы не могут подключиться к Redis/RabbitMQ

Убедитесь, что:
- Redis и RabbitMQ запущены: `docker-compose ps`
- Переменные окружения `REDIS_URL` и `RABBITMQ_URL` настроены правильно
- Сервисы запускаются после инфраструктуры

### ML Service не запускается

```bash
# Проверьте, что виртуальное окружение активировано
cd ml_service
source .venv/bin/activate  # Linux/Mac
# или
.venv\Scripts\activate  # Windows

# Проверьте установку зависимостей
pip list

# Попробуйте переустановить
pip install -r requirements.txt
```

## 📝 Полезные команды

**Примечание**: В WSL2 может потребоваться использовать `sudo` для docker команд.

```bash
# Просмотр статуса Docker контейнеров
sudo docker compose ps

# Просмотр логов всех сервисов
sudo docker compose logs -f

# Просмотр логов конкретного сервиса
sudo docker compose logs -f redis
sudo docker compose logs -f rabbitmq

# Остановка инфраструктуры
sudo docker compose down

# Остановка с удалением volumes
sudo docker compose down -v

# Перезапуск конкретного сервиса
sudo docker compose restart redis
sudo docker compose restart rabbitmq

# Проверка Redis
sudo docker exec cargo-redis redis-cli ping

# Проверка RabbitMQ
sudo docker exec cargo-rabbitmq rabbitmq-diagnostics ping
```

## 🎯 Быстрый старт (краткая версия)

```bash
# 1. Создайте .env файл с SUPABASE_URL и SUPABASE_KEY

# 2. Запустите инфраструктуру
docker-compose up -d redis rabbitmq

# 3. Установите зависимости
npm install
cd services/api-gateway && npm install && cd ../..
cd services/delivery-points && npm install && cd ../..
cd services/vehicles && npm install && cd ../..
cd services/route-optimization && npm install && cd ../..
cd services/routing && npm install && cd ../..
cd ml_service && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && cd ..

# 4. В отдельных терминалах запустите каждый сервис:
# - services/api-gateway: npm run dev
# - services/delivery-points: npm run dev
# - services/vehicles: npm run dev
# - services/route-optimization: npm run dev
# - services/routing: npm run dev
# - ml_service: source .venv/bin/activate && python -m uvicorn app.main:app --host 0.0.0.0 --port 8008 --reload
# - Корень: npm run dev
```

---

**Готово!** Теперь все сервисы должны быть запущены и готовы к работе. 🎉

