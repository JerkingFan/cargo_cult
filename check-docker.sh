#!/bin/bash

echo "🔍 Проверка Docker..."

# Проверка Docker
if command -v docker &> /dev/null; then
    echo "✅ Docker установлен: $(docker --version)"
else
    echo "❌ Docker не найден в PATH"
    echo ""
    echo "Убедитесь, что:"
    echo "1. Docker Desktop запущен на Windows"
    echo "2. WSL Integration включена в Docker Desktop (Settings → Resources → WSL Integration)"
    echo "3. Перезапустите терминал WSL2"
    exit 1
fi

# Проверка Docker Compose
if docker compose version &> /dev/null; then
    echo "✅ Docker Compose доступен: $(docker compose version)"
    COMPOSE_CMD="docker compose"
elif command -v docker-compose &> /dev/null; then
    echo "✅ Docker Compose установлен: $(docker-compose --version)"
    COMPOSE_CMD="docker-compose"
else
    echo "❌ Docker Compose не найден"
    exit 1
fi

# Проверка подключения к Docker daemon и определение необходимости sudo
USE_SUDO=""
if docker ps &> /dev/null; then
    echo "✅ Docker daemon доступен"
    DOCKER_CMD="docker"
    COMPOSE_CMD_FULL="$COMPOSE_CMD"
else
    echo "⚠️  Не удается подключиться к Docker daemon без sudo"
    echo "🔧 Попытка с sudo..."
    if sudo docker ps &> /dev/null; then
        echo "✅ Docker daemon доступен через sudo"
        USE_SUDO="sudo"
        DOCKER_CMD="sudo docker"
        COMPOSE_CMD_FULL="sudo $COMPOSE_CMD"
        echo ""
        echo "💡 Совет: Чтобы не использовать sudo, добавьте пользователя в группу docker:"
        echo "   sudo usermod -aG docker \$USER"
        echo "   Затем перезапустите терминал или выполните: newgrp docker"
else
        echo "❌ Не удается подключиться к Docker daemon даже с sudo"
        echo "Убедитесь, что:"
        echo "1. Docker Desktop запущен на Windows"
        echo "2. WSL Integration включена в Docker Desktop (Settings → Resources → WSL Integration)"
        echo "3. Перезапустите терминал WSL2"
    exit 1
    fi
fi

echo ""
echo "🚀 Запуск инфраструктуры..."
$COMPOSE_CMD_FULL up -d redis rabbitmq

echo ""
echo "⏳ Ожидание готовности сервисов..."
sleep 5

# Проверка Redis
if $DOCKER_CMD exec cargo-redis redis-cli ping &> /dev/null; then
    echo "✅ Redis работает"
else
    echo "⚠️  Redis не отвечает (может еще запускаться)"
fi

# Проверка RabbitMQ
if $DOCKER_CMD exec cargo-rabbitmq rabbitmq-diagnostics ping &> /dev/null; then
    echo "✅ RabbitMQ работает"
    echo "📊 RabbitMQ Management UI: http://localhost:15672"
    echo "   Логин: cargo"
    echo "   Пароль: cargo123"
else
    echo "⚠️  RabbitMQ не отвечает (может еще запускаться)"
fi

echo ""
if [ -n "$USE_SUDO" ]; then
    echo "✨ Готово! Используйте 'sudo $COMPOSE_CMD ps' для проверки статуса"
else
    echo "✨ Готово! Используйте '$COMPOSE_CMD ps' для проверки статуса"
fi


