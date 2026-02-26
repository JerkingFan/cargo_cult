#!/usr/bin/env python3
"""
Скрипт для пересохранения pickle файлов с текущей версией numpy
Это нужно, если файлы были сохранены с numpy 2.0+, а текущий Python не поддерживает его
"""
import sys
import os
from pathlib import Path

# Добавляем путь к data
data_dir = Path(__file__).parent.parent / "data"

print(f"📁 Работаем с директорией: {data_dir}")
print(f"📋 Файлы в директории: {list(data_dir.glob('*.pkl'))}")

try:
    import numpy as np
    print(f"✅ numpy {np.__version__} импортирован")
except ImportError as e:
    print(f"❌ Ошибка импорта numpy: {e}")
    sys.exit(1)

try:
    import joblib
    print(f"✅ joblib {joblib.__version__} импортирован")
except ImportError as e:
    print(f"❌ Ошибка импорта joblib: {e}")
    sys.exit(1)

# Пробуем загрузить файлы с обработкой ошибок версий numpy
def fix_pickle_file(file_path: Path):
    """Пересохранить pickle файл с текущей версией numpy"""
    if not file_path.exists():
        print(f"⚠️ Файл {file_path} не найден")
        return False
    
    print(f"\n📦 Обработка файла: {file_path.name}")
    
    try:
        # Пробуем загрузить через joblib
        data = joblib.load(file_path)
        print(f"✅ Файл загружен успешно")
        
        # Сохраняем заново с текущей версией numpy
        backup_path = file_path.with_suffix('.pkl.backup')
        if not backup_path.exists():
            import shutil
            shutil.copy2(file_path, backup_path)
            print(f"💾 Создана резервная копия: {backup_path.name}")
        
        joblib.dump(data, file_path)
        print(f"✅ Файл пересохранен с numpy {np.__version__}")
        return True
        
    except Exception as e:
        print(f"❌ Ошибка обработки файла: {e}")
        import traceback
        traceback.print_exc()
        return False

# Обрабатываем файлы
files_to_fix = [
    data_dir / "scalers.pkl",
    data_dir / "label_encoders.pkl",
]

success = True
for file_path in files_to_fix:
    if not fix_pickle_file(file_path):
        success = False

if success:
    print("\n✅ Все файлы успешно обработаны!")
    print("Теперь можно запустить ML сервис:")
    print("  uvicorn app.main:app --host 0.0.0.0 --port 8008")
else:
    print("\n❌ Некоторые файлы не удалось обработать")
    print("Возможно, нужно обновить Python до версии 3.9+ для поддержки numpy 2.0+")
    sys.exit(1)

