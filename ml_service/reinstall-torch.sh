#!/bin/bash
# Скрипт для переустановки torch с исправлением проблем с библиотеками

echo "Переустановка torch для исправления проблем с библиотеками..."
echo ""

cd ml_service || exit 1

source .venv/bin/activate

echo "Удаление старого torch..."
pip uninstall torch torchvision torchaudio -y 2>/dev/null || true

echo "Очистка кэша..."
pip cache purge

echo "Установка torch (CPU-only версия)..."
pip install torch --index-url https://download.pytorch.org/whl/cpu --no-cache-dir

echo ""
echo "Проверка установки torch..."
python3 -c "import torch; print(f'✅ torch {torch.__version__} установлен')" || {
    echo "❌ Ошибка импорта torch"
    echo "Пробуем установить через pip напрямую..."
    pip install torch --no-cache-dir
}

echo ""
echo "Готово! Теперь можно запустить сервис:"
echo "  source .venv/bin/activate"
echo "  uvicorn app.main:app --host 0.0.0.0 --port 8008"

