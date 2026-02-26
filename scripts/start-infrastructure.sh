#!/bin/bash

# Скрипт для запуска Docker инфраструктуры

set -e

echo "🚀 Запуск Docker инфраструктуры для Cargo Cult..."

# Проверка наличия .env файла
if [ ! -f .env ]; then
    echo "⚠️  Файл .env не найден. Создаю из .env.example..."
    if [ -f .env.example ]; then
        cp .env.example .env
        echo "✅ Файл .env создан. Пожалуйста, заполните необходимые переменные."
    else
        echo "❌ Файл .env.example не найден!"
        exit 1
    fi
fi

# Проверка наличия Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker не установлен. Пожалуйста, установите Docker."
    exit 1
fi

# Проверка наличия docker-compose
if ! command -v docker-compose &> /dev/null; then
    echo "❌ docker-compose не установлен. Пожалуйста, установите docker-compose."
    exit 1
fi

# Создание директорий для конфигураций
echo "📁 Создание директорий для конфигураций..."
mkdir -p docker/redis
mkdir -p docker/rabbitmq
mkdir -p docker/nginx

# Запуск инфраструктуры
echo "🐳 Запуск Docker контейнеров..."
docker-compose up -d redis rabbitmq

# Ожидание готовности сервисов
echo "⏳ Ожидание готовности сервисов..."
sleep 5

# Проверка Redis
echo "🔍 Проверка Redis..."
if docker exec cargo-redis redis-cli ping > /dev/null 2>&1; then
    echo "✅ Redis работает"
else
    echo "❌ Redis не отвечает"
fi

# Проверка RabbitMQ
echo "🔍 Проверка RabbitMQ..."
if docker exec cargo-rabbitmq rabbitmq-diagnostics ping > /dev/null 2>&1; then
    echo "✅ RabbitMQ работает"
    echo "📊 RabbitMQ Management UI: http://localhost:15672"
    echo "   Логин: cargo"
    echo "   Пароль: cargo123"
else
    echo "❌ RabbitMQ не отвечает"
fi

echo ""
echo "✨ Инфраструктура запущена!"
echo ""
echo "Полезные команды:"
echo "  - Просмотр логов: docker-compose logs -f"
echo "  - Остановка: docker-compose down"
echo "  - Статус: docker-compose ps"

