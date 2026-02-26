@echo off
REM Скрипт для запуска Docker инфраструктуры (Windows)

echo 🚀 Запуск Docker инфраструктуры для Cargo Cult...

REM Проверка наличия .env файла
if not exist .env (
    echo ⚠️  Файл .env не найден. Создаю из .env.example...
    if exist .env.example (
        copy .env.example .env
        echo ✅ Файл .env создан. Пожалуйста, заполните необходимые переменные.
    ) else (
        echo ❌ Файл .env.example не найден!
        exit /b 1
    )
)

REM Проверка наличия Docker
where docker >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ❌ Docker не установлен. Пожалуйста, установите Docker Desktop.
    exit /b 1
)

REM Проверка наличия docker-compose
where docker-compose >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ❌ docker-compose не установлен. Пожалуйста, установите docker-compose.
    exit /b 1
)

REM Создание директорий для конфигураций
echo 📁 Создание директорий для конфигураций...
if not exist docker\redis mkdir docker\redis
if not exist docker\rabbitmq mkdir docker\rabbitmq
if not exist docker\nginx mkdir docker\nginx

REM Запуск инфраструктуры
echo 🐳 Запуск Docker контейнеров...
docker-compose up -d redis rabbitmq

REM Ожидание готовности сервисов
echo ⏳ Ожидание готовности сервисов...
timeout /t 5 /nobreak >nul

REM Проверка Redis
echo 🔍 Проверка Redis...
docker exec cargo-redis redis-cli ping >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo ✅ Redis работает
) else (
    echo ❌ Redis не отвечает
)

REM Проверка RabbitMQ
echo 🔍 Проверка RabbitMQ...
docker exec cargo-rabbitmq rabbitmq-diagnostics ping >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo ✅ RabbitMQ работает
    echo 📊 RabbitMQ Management UI: http://localhost:15672
    echo    Логин: cargo
    echo    Пароль: cargo123
) else (
    echo ❌ RabbitMQ не отвечает
)

echo.
echo ✨ Инфраструктура запущена!
echo.
echo Полезные команды:
echo   - Просмотр логов: docker-compose logs -f
echo   - Остановка: docker-compose down
echo   - Статус: docker-compose ps

pause

