# 🎯 Руководство по оптимизации Llama-2 модели

## Проблема: Модель слишком тяжелая

Llama-2-7b требует много ресурсов:
- Полная версия: ~14GB RAM / 8GB VRAM
- Медленная генерация на CPU
- Долгая загрузка

## Решения

### 1. Квантизация (Лучший вариант) ⭐

**Что это:** Сжатие весов модели с 32-bit до 4-bit или 8-bit с минимальной потерей качества.

**Экономия памяти:**
- 4-bit: ~75% экономии (14GB → ~3.5GB)
- 8-bit: ~50% экономии (14GB → ~7GB)

**Как использовать:**

```bash
# Windows PowerShell
$env:LLAMA_QUANTIZATION="4bit"
uvicorn app.main:app --host 127.0.0.1 --port 8008

# Linux/Mac
export LLAMA_QUANTIZATION=4bit
uvicorn app.main:app --host 127.0.0.1 --port 8008
```

**Требования:**
- 4-bit: GPU с 6GB+ VRAM или CPU с 8GB+ RAM
- 8-bit: GPU с 8GB+ VRAM или CPU с 12GB+ RAM

**Качество:** Практически идентично полной модели (потеря <5%)

### 2. Легкие модели

**TinyLlama** (~2GB RAM):
```bash
export LLAMA_LIGHT_MODEL=true
```

**Плюсы:**
- Очень быстро загружается
- Работает на слабых системах
- Быстрая генерация

**Минусы:**
- Меньше качество ответов
- Ограниченный контекст

### 3. Автоматическая выгрузка

Модель выгружается из памяти после 5 минут неиспользования:

```bash
export LLAMA_AUTO_UNLOAD=true
```

**Когда использовать:**
- Редкие запросы к модели
- Нужно освободить память для других задач
- Работа на сервере с ограниченной памятью

### 4. Комбинированный режим (Максимальная экономия)

```bash
export LLAMA_QUANTIZATION=4bit
export LLAMA_LIGHT_MODEL=true
export LLAMA_AUTO_UNLOAD=true
```

**Результат:**
- Использование памяти: ~2-3GB
- Подходит для слабых систем
- Автоматическая выгрузка при простое

## Сравнение режимов

| Режим | RAM/VRAM | Скорость | Качество | Рекомендация |
|-------|----------|----------|----------|--------------|
| Полная модель | 14GB/8GB | Средняя | ⭐⭐⭐⭐⭐ | Только для мощных систем |
| 8-bit | 7GB/4GB | Быстрая | ⭐⭐⭐⭐ | Хороший баланс |
| 4-bit | 3.5GB/2GB | Быстрая | ⭐⭐⭐⭐ | ⭐ Рекомендуется |
| TinyLlama | 2GB | Очень быстрая | ⭐⭐⭐ | Для слабых систем |
| 4-bit + TinyLlama | 2GB | Очень быстрая | ⭐⭐⭐ | Максимальная экономия |

## Проверка использования памяти

После загрузки модели в логах будет:
```
💾 Используется GPU памяти: 3.45 GB
```

## Troubleshooting

### Ошибка: "Out of memory"
1. Используйте 4-bit квантизацию: `export LLAMA_QUANTIZATION=4bit`
2. Или легкую модель: `export LLAMA_LIGHT_MODEL=true`
3. Или комбинацию обоих

### Ошибка: "bitsandbytes not found"
Установите:
```bash
pip install bitsandbytes
```

### Медленная генерация на CPU
- Используйте квантизацию (не работает на CPU, но уменьшает размер)
- Или используйте легкую модель
- Или рассмотрите использование GPU

### Модель не загружается
Сервис автоматически попробует загрузить легкую модель как fallback.

## Примеры конфигураций

### Для слабого сервера (4GB RAM)
```bash
export LLAMA_LIGHT_MODEL=true
export LLAMA_AUTO_UNLOAD=true
```

### Для среднего сервера (8GB RAM, без GPU)
```bash
export LLAMA_QUANTIZATION=4bit
export LLAMA_AUTO_UNLOAD=true
```

### Для мощного сервера (16GB+ RAM, GPU 8GB+)
```bash
# Без оптимизаций или с 8-bit для баланса
export LLAMA_QUANTIZATION=8bit
```

## Программное использование

```python
from app.llama_service import get_llama_service

# С 4-bit квантизацией
llama_service = get_llama_service(use_quantization="4bit")

# С легкой моделью
llama_service = get_llama_service(use_light_model=True)

# Комбинированный режим
llama_service = get_llama_service(
    use_quantization="4bit",
    use_light_model=True,
    auto_unload=True
)
```

