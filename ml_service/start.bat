@echo off
REM Скрипт для запуска ML сервиса на Windows

echo ========================================
echo Запуск ML сервиса
echo ========================================

REM Проверяем, существует ли виртуальное окружение
if not exist ".venv" (
    echo Создание виртуального окружения...
    python -m venv .venv
    if errorlevel 1 (
        echo ОШИБКА: Не удалось создать виртуальное окружение
        echo Убедитесь, что Python установлен и доступен в PATH
        pause
        exit /b 1
    )
)

REM Активируем виртуальное окружение
echo Активация виртуального окружения...
call .venv\Scripts\activate.bat

REM Проверяем, установлены ли зависимости
echo Проверка зависимостей...
python -c "import uvicorn" 2>nul
if errorlevel 1 (
    echo Установка зависимостей...
    echo Это может занять несколько минут...
    pip install -r requirements.txt
    if errorlevel 1 (
        echo ОШИБКА: Не удалось установить зависимости
        echo Попробуйте установить вручную: pip install -r requirements.txt
        pause
        exit /b 1
    )
)

REM Проверяем переменную окружения для алгоритмического чата
if "%USE_ALGORITHMIC_CHAT%"=="" (
    echo.
    echo Используется режим по умолчанию (Llama-2)
    echo Для использования алгоритмического чата установите:
    echo   set USE_ALGORITHMIC_CHAT=true
    echo.
) else (
    echo.
    echo Используется алгоритмический чат (без моделей)
    echo.
)

REM Запускаем сервер
echo ========================================
echo Запуск сервера на http://127.0.0.1:8008
echo ========================================
echo.
uvicorn app.main:app --host 127.0.0.1 --port 8008

pause

