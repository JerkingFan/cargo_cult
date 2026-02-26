#!/bin/bash
# Скрипт для остановки всех сервисов

echo "🛑 Остановка всех сервисов..."

# Останавливаем процессы по PID файлам
if [ -d "logs" ]; then
    for pidfile in logs/*.pid; do
        if [ -f "$pidfile" ]; then
            pid=$(cat "$pidfile")
            if ps -p "$pid" > /dev/null 2>&1; then
                echo "Остановка процесса $pid..."
                kill "$pid" 2>/dev/null || true
            fi
        fi
    done
fi

# Останавливаем все процессы npm run dev
pkill -f "npm run dev" 2>/dev/null || true
pkill -f "ts-node-dev" 2>/dev/null || true
pkill -f "vite" 2>/dev/null || true

echo "✅ Все сервисы остановлены"

