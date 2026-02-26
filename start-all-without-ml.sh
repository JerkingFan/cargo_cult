#!/bin/bash
# Скрипт для запуска всего проекта без ML сервиса

set -e

# Сохраняем корневую директорию проекта
WORKSPACE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$WORKSPACE_ROOT"

echo "🚀 Запуск проекта без ML сервиса..."

# Цвета для вывода
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Функция для проверки установки зависимостей
check_dependencies() {
    local service_path=$1
    local service_name=$2
    
    if [ ! -d "$service_path/node_modules" ]; then
        echo -e "${YELLOW}⚠️  Установка зависимостей для $service_name...${NC}"
        cd "$service_path"
        npm install
        cd - > /dev/null
    else
        echo -e "${GREEN}✅ Зависимости для $service_name уже установлены${NC}"
    fi
}

# Проверка зависимостей корневого проекта
echo ""
echo "📦 Проверка зависимостей..."
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}⚠️  Установка зависимостей корневого проекта...${NC}"
    npm install
else
    echo -e "${GREEN}✅ Зависимости корневого проекта уже установлены${NC}"
fi

# Проверка зависимостей для каждого сервиса
check_dependencies "services/api-gateway" "API Gateway"
check_dependencies "services/delivery-points" "Delivery Points"
check_dependencies "services/vehicles" "Vehicles"
check_dependencies "services/route-optimization" "Route Optimization"
check_dependencies "services/routing" "Routing"

echo ""
echo "🔧 Запуск сервисов..."

# Создаем директорию для логов
mkdir -p logs

# Функция для запуска сервиса в фоне
start_service() {
    local service_path=$1
    local service_name=$2
    local port=$3
    
    echo -e "${GREEN}🚀 Запуск $service_name на порту $port...${NC}"
    cd "$service_path"
    npm run dev > "${WORKSPACE_ROOT}/logs/${service_name}.log" 2>&1 &
    echo $! > "${WORKSPACE_ROOT}/logs/${service_name}.pid"
    cd - > /dev/null
    sleep 2
}

# Запускаем все сервисы
start_service "services/api-gateway" "api-gateway" "3000"
start_service "services/delivery-points" "delivery-points" "3001"
start_service "services/vehicles" "vehicles" "3002"
start_service "services/route-optimization" "route-optimization" "3003"
start_service "services/routing" "routing" "3004"

# Запускаем фронтенд
echo -e "${GREEN}🚀 Запуск фронтенда на порту 5173...${NC}"
npm run dev > "${WORKSPACE_ROOT}/logs/frontend.log" 2>&1 &
echo $! > "${WORKSPACE_ROOT}/logs/frontend.pid"

echo ""
echo -e "${GREEN}✨ Все сервисы запущены!${NC}"
echo ""
echo "📊 Доступные сервисы:"
echo "   - Фронтенд: http://localhost:5173"
echo "   - API Gateway: http://localhost:3000"
echo "   - API Gateway Swagger: http://localhost:3000/api-docs"
echo "   - Delivery Points: http://localhost:3001"
echo "   - Vehicles: http://localhost:3002"
echo "   - Route Optimization: http://localhost:3003"
echo "   - Routing: http://localhost:3004"
echo ""
echo "📝 Логи находятся в директории logs/"
echo ""
echo "🛑 Для остановки всех сервисов выполните:"
echo "   bash stop-all.sh"
echo "   или"
echo "   pkill -f 'npm run dev'"

