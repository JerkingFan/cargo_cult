#!/bin/bash
# Простой скрипт для запуска инфраструктуры в WSL2

echo "🚀 Запуск инфраструктуры (Redis, RabbitMQ)..."

# Используем sudo для docker команд в WSL2
sudo docker compose up -d redis rabbitmq

echo ""
echo "⏳ Ожидание готовности сервисов..."
sleep 5

# Проверка Redis
if sudo docker exec cargo-redis redis-cli ping &> /dev/null; then
    echo "✅ Redis работает"
else
    echo "⚠️  Redis еще запускается..."
fi

# Проверка RabbitMQ
if sudo docker exec cargo-rabbitmq rabbitmq-diagnostics ping &> /dev/null; then
    echo "✅ RabbitMQ работает"
    echo ""
    echo "📊 RabbitMQ Management UI: http://localhost:15672"
    echo "   Логин: cargo"
    echo "   Пароль: cargo123"
else
    echo "⚠️  RabbitMQ еще запускается..."
fi

echo ""
echo "✨ Готово! Используйте 'sudo docker compose ps' для проверки статуса"


