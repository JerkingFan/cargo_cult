# Многоэтапный Dockerfile для ml-service
# Цель по умолчанию: minimal (алгоритмический чат + предсказания, без Llama/transformers)
# Полный образ с Llama: docker build --target full .

# -----------------------------------------------------------------------------
# Базовый этап: система и настройка pip
# -----------------------------------------------------------------------------
FROM python:3.10-slim AS base

RUN apt-get update && apt-get install -y \
    gcc \
    g++ \
    curl \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --upgrade pip setuptools wheel && \
    pip config set global.timeout 300 && \
    pip config set global.retries 5

WORKDIR /app

# -----------------------------------------------------------------------------
# Лёгкий образ: предсказания (travel/unloading/traffic) + алгоритмический чат
# Без transformers, accelerate, bitsandbytes, optimum — быстрая сборка и малый размер
# -----------------------------------------------------------------------------
FROM base AS minimal

RUN pip install --no-cache-dir \
    --default-timeout=300 \
    --retries=5 \
    fastapi>=0.100.0 \
    uvicorn[standard]>=0.23.0 \
    pydantic>=2.0.0 \
    redis>=5.0.0 \
    pika>=1.3.0 \
    joblib>=1.3.0 \
    numpy>=2.0.0 \
    scikit-learn>=1.3.0

# PyTorch CPU-only — без CUDA, быстрая установка
RUN pip install --no-cache-dir \
    --default-timeout=600 \
    --retries=5 \
    torch>=2.0.0 --index-url https://download.pytorch.org/whl/cpu

COPY app/ ./app/

EXPOSE 8008
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8008"]

# -----------------------------------------------------------------------------
# Полный образ: minimal + Llama/тяжёлые ML (transformers, bitsandbytes и т.д.)
# Сборка: docker build --target full .
# -----------------------------------------------------------------------------
FROM minimal AS full

RUN pip install --no-cache-dir \
    --default-timeout=300 \
    --retries=5 \
    transformers>=4.35.0 \
    accelerate>=0.24.0 \
    bitsandbytes>=0.41.0 \
    optimum>=1.14.0

# По умолчанию собираем лёгкий образ (последний этап без --target)
FROM minimal
