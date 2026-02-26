# Использование Llama-2-7b-chat-hf модели

## 🚀 Оптимизации для тяжелых моделей

Если модель слишком тяжелая для вашей системы, есть несколько вариантов:

### 1. **Квантизация (4-bit / 8-bit)** ⭐ Рекомендуется
Экономит до 75% памяти при минимальной потере качества:

```bash
# Использовать 4-bit квантизацию (экономит ~75% памяти)
export LLAMA_QUANTIZATION=4bit

# Или 8-bit (экономит ~50% памяти)
export LLAMA_QUANTIZATION=8bit
```

**Требования:**
- 4-bit: GPU с 6GB+ VRAM или CPU с 8GB+ RAM
- 8-bit: GPU с 8GB+ VRAM или CPU с 12GB+ RAM

### 2. **Легкие модели**
Используйте более легкие альтернативы:

```bash
# Использовать легкую модель (TinyLlama ~2GB)
export LLAMA_LIGHT_MODEL=true
```

**Доступные легкие модели:**
- `TinyLlama` (~2GB RAM) - быстрая, но менее качественная
- `Phi-2` (~5GB RAM) - хороший баланс
- `Llama-2-1b` (~2GB RAM) - мини версия Llama-2

### 3. **Автоматическая выгрузка**
Модель выгружается из памяти после 5 минут неиспользования:

```bash
export LLAMA_AUTO_UNLOAD=true
```

### 4. **Комбинированный режим (максимальная экономия)**
```bash
export LLAMA_QUANTIZATION=4bit
export LLAMA_LIGHT_MODEL=true
export LLAMA_AUTO_UNLOAD=true
```

## Установка зависимостей

```bash
cd ml_service
python -m venv .venv

# Windows:
.venv\Scripts\activate

# Linux/Mac:
source .venv/bin/activate

pip install -r requirements.txt
```

## Запуск сервиса

```bash
# Для локального доступа (только с этой машины):
uvicorn app.main:app --host 127.0.0.1 --port 8008

# Для доступа извне (на сервере):
uvicorn app.main:app --host 0.0.0.0 --port 8008
```

## Использование API

### Проверка статуса

```bash
curl http://localhost:8008/health
```

Ответ:
```json
{
  "status": "ok",
  "models_loaded": true,
  "models": ["travel_time", "traffic", "unloading_time"],
  "llama_loaded": false
}
```

### Генерация ответа через Llama-2

```bash
curl -X POST http://localhost:8008/v1/chat \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      {"role": "user", "content": "Who are you?"}
    ],
    "max_new_tokens": 100,
    "temperature": 0.7,
    "top_p": 0.9,
    "do_sample": true
  }'
```

Ответ:
```json
{
  "response": "I am LLaMA, a large language model...",
  "model": "meta-llama/Llama-2-7b-chat-hf"
}
```

### Пример с несколькими сообщениями

```bash
curl -X POST http://localhost:8008/v1/chat \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      {"role": "system", "content": "You are a helpful assistant."},
      {"role": "user", "content": "What is the capital of France?"}
    ],
    "max_new_tokens": 50
  }'
```

## Параметры запроса

- `messages`: Список сообщений в формате `[{"role": "user", "content": "..."}]`
  - `role`: может быть `"user"`, `"assistant"`, или `"system"`
  - `content`: текст сообщения
- `max_new_tokens`: Максимальное количество токенов для генерации (по умолчанию: 100)
- `temperature`: Температура для генерации, контролирует случайность (по умолчанию: 0.7)
- `top_p`: Top-p sampling параметр (по умолчанию: 0.9)
- `do_sample`: Использовать ли sampling (по умолчанию: true)

## Использование из Python

```python
import requests

# Простой запрос
response = requests.post(
    "http://localhost:8008/v1/chat",
    json={
        "messages": [
            {"role": "user", "content": "Who are you?"}
        ],
        "max_new_tokens": 40
    }
)

print(response.json()["response"])
```

## Использование напрямую в коде

```python
from app.llama_service import get_llama_service

# Получаем сервис
llama_service = get_llama_service()

# Загружаем модель (только один раз)
llama_service.load_model()

# Генерируем ответ
messages = [
    {"role": "user", "content": "Who are you?"}
]

response = llama_service.generate_response(
    messages=messages,
    max_new_tokens=40
)

print(response)
```

## Требования

### Полная модель Llama-2-7b (без оптимизаций)
- **Минимум 14GB RAM** (CPU) или **8GB VRAM** (GPU)
- **Рекомендуется GPU** с 10GB+ VRAM для комфортной работы

### С 4-bit квантизацией
- **Минимум 6GB VRAM** (GPU) или **8GB RAM** (CPU)
- Экономия памяти: ~75%

### С 8-bit квантизацией
- **Минимум 8GB VRAM** (GPU) или **12GB RAM** (CPU)
- Экономия памяти: ~50%

### Легкие модели
- **TinyLlama**: ~2GB RAM
- **Phi-2**: ~5GB RAM
- **Llama-2-1b**: ~2GB RAM

## Автоматический выбор режима

Сервис автоматически определяет оптимальный режим:
- Если GPU < 8GB или CPU → автоматически использует 4-bit квантизацию
- Если не хватает памяти → пробует загрузить легкую модель как fallback

## Примечания

- Первая загрузка модели может занять несколько минут
- Модель загружается из Hugging Face Hub, требуется интернет-соединение
- Для использования модели нужен доступ к Hugging Face (может потребоваться токен для gated моделей)
- Модель автоматически использует GPU, если доступен, иначе CPU

