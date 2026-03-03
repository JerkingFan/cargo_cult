# 🔍 Анализ подводных камней проекта Cargo Cult

## 🚨 Критические проблемы

### 1. Docker Build для ML Service - зависание при установке зависимостей

**Проблема**: Сборка образа `ml-service` зависает на этапе `pip install`, особенно при загрузке больших пакетов NVIDIA CUDA (torch, transformers, accelerate и т.д.).

**Причины**:
- ❌ Нет таймаутов для pip install
- ❌ Нет retry логики при сетевых ошибках
- ❌ Неоптимальный порядок установки зависимостей
- ❌ Нет использования pip cache
- ❌ Нет разделения на слои для лучшего кеширования
- ❌ Отсутствие указания конкретных версий CUDA для torch

**Текущий Dockerfile** (`ml_service/Dockerfile`):
```dockerfile
FROM python:3.10-slim
WORKDIR /app
RUN apt-get update && apt-get install -y gcc g++ && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt  # ⚠️ Проблема здесь
COPY app/ ./app/
EXPOSE 8008
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8008"]
```

**Рекомендации**:
1. Добавить таймауты и retry для pip
2. Оптимизировать порядок зависимостей (torch первым)
3. Использовать multi-stage build
4. Добавить pip cache
5. Указать конкретные версии CUDA для torch

### 2. Отсутствие .env файла

**Проблема**: Проект требует `.env` файл с `SUPABASE_URL` и `SUPABASE_KEY`, но:
- ❌ Нет `.env.example` файла в репозитории
- ❌ Нет валидации переменных окружения при старте сервисов
- ❌ Сервисы падают с неясными ошибками при отсутствии переменных

**Где используется**:
- `services/delivery-points/src/services/delivery-points.service.ts`
- `services/vehicles/src/services/vehicles.service.ts`
- `shared/supabase-rest.ts`

**Рекомендации**:
1. Создать `.env.example` с шаблоном
2. Добавить валидацию переменных при старте
3. Улучшить сообщения об ошибках

### 3. Неоптимальная структура requirements.txt

**Проблема**: `ml_service/requirements.txt` содержит:
```txt
torch>=2.0.0  # ⚠️ Может скачать CPU версию, потом CUDA пакеты
transformers>=4.35.0  # ⚠️ Очень большой пакет
accelerate>=0.24.0
bitsandbytes>=0.41.0
optimum>=1.14.0
```

**Проблемы**:
- ❌ Нет указания версии CUDA для torch
- ❌ Нет фиксации версий (может привести к несовместимости)
- ❌ Большие пакеты без оптимизации порядка установки
- ❌ Нет разделения на обязательные и опциональные зависимости

**Рекомендации**:
1. Использовать `torch` с указанием индекса CUDA
2. Зафиксировать версии для стабильности
3. Разделить на `requirements.txt` и `requirements-dev.txt`

### 4. Отсутствие обработки ошибок при отсутствии зависимостей

**Проблема**: В `ml_service/app/main.py`:
- ❌ Модели могут не загрузиться, но сервис все равно запускается
- ❌ Нет graceful degradation
- ❌ Health check может показывать "ok" даже при ошибках

**Рекомендации**:
1. Добавить проверку загрузки моделей при старте
2. Улучшить health check endpoint
3. Добавить fallback режимы

## ⚠️ Средние проблемы

### 5. Docker Compose - отсутствие оптимизаций сборки

**Проблема**: `docker-compose.yml` не использует:
- ❌ BuildKit для параллельной сборки
- ❌ Build args для оптимизации
- ❌ Кеширование слоев между сборками

**Рекомендации**:
```yaml
services:
  ml-service:
    build:
      context: ./ml_service
      dockerfile: Dockerfile
      args:
        PIP_INDEX_URL: ${PIP_INDEX_URL:-https://pypi.org/simple}
```

### 6. Отсутствие .dockerignore файлов

**Проблема**: В Docker context попадают ненужные файлы:
- `node_modules/`
- `.venv/`
- `__pycache__/`
- Большие файлы данных

**Рекомендации**:
1. Создать `.dockerignore` в корне и в `ml_service/`
2. Исключить ненужные файлы

### 7. Health checks могут быть неоптимальными

**Проблема**: Health check для `ml-service` использует Python urllib, который может быть медленным:
```yaml
healthcheck:
  test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8008/health').read()"]
```

**Рекомендации**:
1. Использовать `curl` или `wget` (установить в образ)
2. Или использовать встроенный health check FastAPI

### 8. Отсутствие лимитов ресурсов

**Проблема**: В `docker-compose.yml` нет ограничений на:
- ❌ Память (memory)
- ❌ CPU
- ❌ Дисковое пространство

**Рекомендации**:
```yaml
ml-service:
  deploy:
    resources:
      limits:
        memory: 4G
        cpus: '2.0'
```

## 📝 Мелкие проблемы

### 9. Нет документации по решению проблем с Docker

**Рекомендации**: Создать `TROUBLESHOOTING.md` с:
- Решениями проблем с Docker build
- Настройкой прокси для pip
- Решениями проблем с сетью

### 10. CORS настроен слишком широко

**Проблема**: В `ml_service/app/main.py`:
```python
allow_origins=["*"]  # ⚠️ Небезопасно для продакшена
```

**Рекомендации**: Использовать переменные окружения для origins

### 11. Отсутствие версионирования зависимостей

**Проблема**: В `package.json` файлах могут быть `^` или `~`, что приводит к разным версиям в разных окружениях.

**Рекомендации**: Использовать точные версии или lock файлы

## 🛠️ Рекомендуемые исправления (приоритет)

### Высокий приоритет

1. ✅ **Оптимизировать Dockerfile для ml-service**
   - Добавить таймауты и retry
   - Использовать multi-stage build
   - Оптимизировать порядок зависимостей

2. ✅ **Создать .env.example**
   - Шаблон с комментариями
   - Валидация при старте

3. ✅ **Исправить requirements.txt**
   - Указать версии CUDA для torch
   - Зафиксировать версии

### Средний приоритет

4. ✅ **Добавить .dockerignore**
5. ✅ **Улучшить health checks**
6. ✅ **Добавить лимиты ресурсов**

### Низкий приоритет

7. ✅ **Создать TROUBLESHOOTING.md**
8. ✅ **Исправить CORS настройки**
9. ✅ **Добавить версионирование**

## 📊 Статистика проблем

- **Критические**: 4
- **Средние**: 4
- **Мелкие**: 3
- **Всего**: 11

## 🎯 Следующие шаги

1. Начать с оптимизации Dockerfile для ml-service
2. Создать .env.example
3. Добавить валидацию переменных окружения
4. Оптимизировать requirements.txt

