"""Загрузка и использование PyTorch моделей для оптимизации маршрутов"""
import os
import sys

# Проверяем версию numpy перед импортом
try:
    import numpy as np
    print(f"✅ numpy {np.__version__} импортирован успешно")
    
    # Создаем заглушку для numpy._core, если её нет (для загрузки pickle файлов, сохраненных с numpy 2.0+)
    if not hasattr(np, '_core'):
        print(f"⚠️ numpy._core недоступен, создаем заглушку для совместимости")
        import sys
        import types
        
        # Создаем модуль-заглушку для numpy._core
        numpy_core = types.ModuleType('numpy._core')
        numpy_core._multiarray_umath = types.ModuleType('numpy._core._multiarray_umath')
        
        # Добавляем необходимые атрибуты для совместимости
        def _get_array_from_pickle(*args, **kwargs):
            # Пробуем использовать стандартный numpy array
            return np.array(*args, **kwargs)
        
        numpy_core._multiarray_umath._get_array_from_pickle = _get_array_from_pickle
        
        # Регистрируем модуль в sys.modules
        sys.modules['numpy._core'] = numpy_core
        sys.modules['numpy._core._multiarray_umath'] = numpy_core._multiarray_umath
        
        print(f"✅ Заглушка numpy._core создана")
    else:
        print(f"✅ numpy._core доступен (numpy 2.0+)")
        
except ImportError as e:
    print(f"❌ Ошибка импорта numpy: {e}")
    sys.exit(1)

import torch
import torch.nn as nn
import joblib
from pathlib import Path
from typing import Dict, Any, Optional

# Путь к папке data относительно ml_service
# __file__ = ml_service/app/models.py
# parent = ml_service/app/
# parent.parent = ml_service/
# parent.parent.parent = корень проекта/
# / "data" = корень проекта/data/
DATA_DIR = Path(__file__).parent.parent.parent / "data"

# Альтернативный путь: если запускаем из ml_service, используем абсолютный путь
if not DATA_DIR.exists():
    # Пробуем найти data относительно текущей рабочей директории
    import os
    cwd = Path(os.getcwd())
    # Если мы в ml_service, поднимаемся на уровень выше
    if cwd.name == "ml_service" or (cwd / "ml_service").exists():
        DATA_DIR = cwd.parent / "data" if cwd.name == "ml_service" else cwd / "data"
    else:
        # Ищем data в текущей директории или родительской
        if (cwd / "data").exists():
            DATA_DIR = cwd / "data"
        elif (cwd.parent / "data").exists():
            DATA_DIR = cwd.parent / "data"

print(f"🔍 DATA_DIR установлен в: {DATA_DIR.absolute()}")
print(f"📁 DATA_DIR существует: {DATA_DIR.exists()}")
if DATA_DIR.exists():
    print(f"📋 Файлы в DATA_DIR: {list(DATA_DIR.glob('*'))}")


class TravelTimeModel(nn.Module):
    """Модель для предсказания времени проезда"""
    
    def __init__(self, input_size, hidden_layers, dropout_rate=0.2):
        super().__init__()
        
        layers = []
        prev_size = input_size
        
        for hidden_size in hidden_layers:
            layers.append(nn.Linear(prev_size, hidden_size))
            layers.append(nn.BatchNorm1d(hidden_size))
            layers.append(nn.ReLU())
            layers.append(nn.Dropout(dropout_rate))
            prev_size = hidden_size
        
        layers.append(nn.Linear(prev_size, 1))
        
        self.model = nn.Sequential(*layers)
    
    def forward(self, x):
        return self.model(x)


class UnloadingTimeModel(nn.Module):
    """Модель для предсказания времени разгрузки"""
    
    def __init__(self, input_size, hidden_layers, dropout_rate=0.1):
        super().__init__()
        
        layers = []
        prev_size = input_size
        
        for hidden_size in hidden_layers:
            layers.append(nn.Linear(prev_size, hidden_size))
            layers.append(nn.BatchNorm1d(hidden_size))
            layers.append(nn.ReLU())
            layers.append(nn.Dropout(dropout_rate))
            prev_size = hidden_size
        
        layers.append(nn.Linear(prev_size, 1))
        
        self.model = nn.Sequential(*layers)
    
    def forward(self, x):
        return self.model(x)


class TrafficModel(nn.Module):
    """Модель для предсказания трафика"""
    
    def __init__(self, input_size, hidden_layers, dropout_rate=0.3):
        super().__init__()
        
        layers = []
        prev_size = input_size
        
        for hidden_size in hidden_layers:
            layers.append(nn.Linear(prev_size, hidden_size))
            layers.append(nn.BatchNorm1d(hidden_size))
            layers.append(nn.ReLU())
            layers.append(nn.Dropout(dropout_rate))
            prev_size = hidden_size
        
        layers.append(nn.Linear(prev_size, 1))
        layers.append(nn.Sigmoid())  # Трафик от 0 до 1
        
        self.model = nn.Sequential(*layers)
    
    def forward(self, x):
        return self.model(x)


class MLModelLoader:
    """Загрузка и использование моделей"""
    
    def __init__(self, data_dir: Optional[Path] = None):
        self.data_dir = data_dir or DATA_DIR
        self.models: Dict[str, nn.Module] = {}
        self.scalers: Dict[str, Any] = {}
        self.label_encoders: Dict[str, Any] = {}
        self._loaded = False
    
    def load_all(self) -> bool:
        """Загрузить все модели и препроцессоры"""
        try:
            # Загружаем препроцессоры
            scalers_path = self.data_dir / "scalers.pkl"
            encoders_path = self.data_dir / "label_encoders.pkl"
            
            if scalers_path.exists():
                print(f"📦 Загрузка scalers из {scalers_path}")
                try:
                    self.scalers = joblib.load(scalers_path)
                    print("✅ Scalers загружены успешно")
                except Exception as e:
                    print(f"❌ Ошибка загрузки scalers: {e}")
                    import traceback
                    traceback.print_exc()
                    # Пробуем загрузить с обработкой версий numpy
                    # Используем pickle с явной обработкой модулей numpy
                    try:
                        import pickle
                        import importlib
                        
                        # Временно добавляем алиас для numpy._core
                        if not hasattr(np, '_core'):
                            # Создаем заглушку для numpy._core
                            class NumpyCoreStub:
                                pass
                            import sys
                            sys.modules['numpy._core'] = NumpyCoreStub()
                            sys.modules['numpy._core._multiarray_umath'] = NumpyCoreStub()
                        
                        with open(scalers_path, 'rb') as f:
                            self.scalers = pickle.load(f)
                        print("✅ Scalers загружены через pickle с обработкой версий")
                    except Exception as e2:
                        print(f"❌ Ошибка загрузки через pickle: {e2}")
                        print("💡 Попробуйте запустить: python3 ml_service/fix_pickle_files.py")
                        return False
            else:
                print(f"⚠️ Файл {scalers_path} не найден")
                return False
            
            if encoders_path.exists():
                print(f"📦 Загрузка label_encoders из {encoders_path}")
                try:
                    self.label_encoders = joblib.load(encoders_path)
                    print("✅ Label encoders загружены успешно")
                except Exception as e:
                    print(f"❌ Ошибка загрузки label_encoders: {e}")
                    import traceback
                    traceback.print_exc()
                    # Пробуем загрузить с обработкой версий numpy
                    try:
                        import pickle
                        import importlib
                        import types
                        
                        # Убеждаемся, что заглушка numpy._core создана
                        if 'numpy._core' not in sys.modules:
                            numpy_core = types.ModuleType('numpy._core')
                            numpy_core._multiarray_umath = types.ModuleType('numpy._core._multiarray_umath')
                            sys.modules['numpy._core'] = numpy_core
                            sys.modules['numpy._core._multiarray_umath'] = numpy_core._multiarray_umath
                        
                        # Используем Unpickler с кастомной обработкой
                        class NumpyCompatibleUnpickler(pickle.Unpickler):
                            def find_class(self, module, name):
                                # Перенаправляем numpy._core на numpy
                                if module.startswith('numpy._core'):
                                    module = module.replace('numpy._core', 'numpy')
                                return super().find_class(module, name)
                        
                        with open(encoders_path, 'rb') as f:
                            unpickler = NumpyCompatibleUnpickler(f)
                            self.label_encoders = unpickler.load()
                        print("✅ Label encoders загружены через pickle с обработкой версий")
                    except Exception as e2:
                        print(f"❌ Ошибка загрузки через pickle: {e2}")
                        import traceback
                        traceback.print_exc()
                        print("💡 Файлы были сохранены с numpy 2.0+, но Python 3.8 не поддерживает его")
                        print("💡 Нужно либо обновить Python до 3.9+, либо пересохранить файлы с numpy 1.24.x")
                        return False
            else:
                print(f"⚠️ Файл {encoders_path} не найден")
                return False
            
            # Загружаем модели
            # Определяем размеры входных признаков на основе скрипта
            # travel_time: 7 numeric + 3 categorical = 10
            # unloading_time: 4 numeric + 4 categorical + 3 binary = 11
            # traffic: 6 numeric + 2 categorical = 8
            
            # Travel Time Model
            travel_model_path = self.data_dir / "travel_time_model.pth"
            if travel_model_path.exists():
                try:
                    # Пробуем загрузить как state_dict
                    state_dict = torch.load(travel_model_path, map_location='cpu')
                    # Стандартная архитектура из скрипта: [128, 64, 32]
                    model = TravelTimeModel(input_size=10, hidden_layers=[128, 64, 32], dropout_rate=0.2)
                    model.load_state_dict(state_dict)
                    model.eval()
                    self.models['travel_time'] = model
                    print("✅ Модель travel_time загружена")
                except Exception as e:
                    print(f"❌ Ошибка загрузки travel_time_model: {e}")
                    return False
            else:
                print(f"⚠️ Файл {travel_model_path} не найден")
                return False
            
            # Unloading Time Model
            unloading_model_path = self.data_dir / "unloading_time_model.pth"
            if unloading_model_path.exists():
                try:
                    state_dict = torch.load(unloading_model_path, map_location='cpu')
                    # Архитектура: [64, 32, 16]
                    model = UnloadingTimeModel(input_size=11, hidden_layers=[64, 32, 16], dropout_rate=0.1)
                    model.load_state_dict(state_dict)
                    model.eval()
                    self.models['unloading_time'] = model
                    print("✅ Модель unloading_time загружена")
                except Exception as e:
                    print(f"❌ Ошибка загрузки unloading_time_model: {e}")
                    return False
            else:
                print(f"⚠️ Файл {unloading_model_path} не найден")
                return False
            
            # Traffic Model
            traffic_model_path = self.data_dir / "traffic_model.pth"
            if traffic_model_path.exists():
                try:
                    state_dict = torch.load(traffic_model_path, map_location='cpu')
                    # Архитектура: [256, 128, 64]
                    model = TrafficModel(input_size=8, hidden_layers=[256, 128, 64], dropout_rate=0.3)
                    model.load_state_dict(state_dict)
                    model.eval()
                    self.models['traffic'] = model
                    print("✅ Модель traffic загружена")
                except Exception as e:
                    print(f"❌ Ошибка загрузки traffic_model: {e}")
                    return False
            else:
                print(f"⚠️ Файл {traffic_model_path} не найден")
                return False
            
            self._loaded = True
            return True
        
        except Exception as e:
            print(f"❌ Ошибка при загрузке моделей: {e}")
            return False
    
    def predict_travel_time(self, features_dict: Dict[str, Any]) -> float:
        """Предсказание времени проезда (в минутах)"""
        if 'travel_time' not in self.models:
            raise ValueError("Модель travel_time не загружена!")
        
        model = self.models['travel_time']
        
        # Числовые признаки
        numeric_features = [
            'segment_length_km', 'speed_limit_kmh', 'temperature',
            'snow_depth_cm', 'traffic_level', 'lanes_count', 'visibility_km'
        ]
        numeric_values = [features_dict.get(f, 0) for f in numeric_features]
        
        # Категориальные признаки
        categorical_features = [
            'weather_condition', 'time_of_day_category', 'road_type'
        ]
        categorical_values = []
        for feature in categorical_features:
            le = self.label_encoders.get(f'travel_{feature}')
            if le:
                value = features_dict.get(feature, 'unknown')
                if value not in le.classes_:
                    value = 'unknown'
                try:
                    categorical_values.append(le.transform([value])[0])
                except:
                    categorical_values.append(0)
            else:
                categorical_values.append(0)
        
        # Нормализация числовых признаков
        scaler = self.scalers.get('travel_numeric')
        if scaler:
            numeric_values = scaler.transform([numeric_values])[0]
        
        # Объединение признаков
        features = np.hstack([numeric_values, categorical_values])
        
        # Предсказание
        model.eval()
        with torch.no_grad():
            features_tensor = torch.FloatTensor(features).unsqueeze(0)
            prediction = model(features_tensor).item()
        
        return max(0.1, prediction)  # Минимум 0.1 минуты
    
    def predict_unloading_time(self, features_dict: Dict[str, Any]) -> float:
        """Предсказание времени разгрузки (в минутах)"""
        if 'unloading_time' not in self.models:
            raise ValueError("Модель unloading_time не загружена!")
        
        model = self.models['unloading_time']
        
        # Числовые признаки
        numeric_features = [
            'cargo_weight_kg', 'cargo_volume_m3', 'hour_of_day', 'floor_number'
        ]
        numeric_values = [features_dict.get(f, 0) for f in numeric_features]
        
        # Категориальные признаки
        categorical_features = [
            'location_type', 'cargo_type', 'weather_condition', 'parking_type'
        ]
        categorical_values = []
        for feature in categorical_features:
            le = self.label_encoders.get(f'unloading_{feature}')
            if le:
                value = features_dict.get(feature, 'unknown')
                if value not in le.classes_:
                    value = 'unknown'
                try:
                    categorical_values.append(le.transform([value])[0])
                except:
                    categorical_values.append(0)
            else:
                categorical_values.append(0)
        
        # Бинарные признаки
        binary_features = [
            'security_check_required', 'elevator_available', 'assistance_required'
        ]
        binary_values = [float(features_dict.get(f, False)) for f in binary_features]
        
        # Нормализация числовых признаков
        scaler = self.scalers.get('unloading_numeric')
        if scaler:
            numeric_values = scaler.transform([numeric_values])[0]
        
        # Объединение признаков
        features = np.hstack([numeric_values, categorical_values, binary_values])
        
        # Предсказание
        model.eval()
        with torch.no_grad():
            features_tensor = torch.FloatTensor(features).unsqueeze(0)
            prediction = model(features_tensor).item()
        
        return max(1.0, prediction)  # Минимум 1 минута
    
    def predict_traffic_level(self, features_dict: Dict[str, Any]) -> float:
        """Предсказание уровня трафика (0-1)"""
        if 'traffic' not in self.models:
            # Фолбэк: базовая логика
            hour = features_dict.get('hour', 12)
            if 7 <= hour <= 9 or 16 <= hour <= 19:
                return 0.8
            else:
                return 0.3
        
        model = self.models['traffic']
        
        # Числовые признаки
        numeric_features = [
            'segment_length_km', 'speed_limit_kmh', 'lanes_count',
            'hour', 'traffic_multiplier', 'is_weekend'
        ]
        numeric_values = [features_dict.get(f, 0) for f in numeric_features]
        
        # Категориальные признаки
        categorical_features = ['road_type', 'time_category']
        categorical_values = []
        for feature in categorical_features:
            le = self.label_encoders.get(f'traffic_{feature}')
            if le:
                value = features_dict.get(feature, 'unknown')
                if value not in le.classes_:
                    value = 'unknown'
                try:
                    categorical_values.append(le.transform([value])[0])
                except:
                    categorical_values.append(0)
            else:
                categorical_values.append(0)
        
        # Нормализация числовых признаков
        scaler = self.scalers.get('traffic_numeric')
        if scaler:
            numeric_values = scaler.transform([numeric_values])[0]
        
        # Объединение признаков
        features = np.hstack([numeric_values, categorical_values])
        
        # Предсказание
        model.eval()
        with torch.no_grad():
            features_tensor = torch.FloatTensor(features).unsqueeze(0)
            prediction = model(features_tensor).item()
        
        return max(0.01, min(0.99, prediction))  # Ограничиваем 0.01-0.99


# Глобальный экземпляр загрузчика
_model_loader: Optional[MLModelLoader] = None


def get_model_loader() -> MLModelLoader:
    """Получить или создать загрузчик моделей"""
    global _model_loader
    if _model_loader is None:
        _model_loader = MLModelLoader()
        if not _model_loader.load_all():
            raise RuntimeError("Не удалось загрузить модели!")
    return _model_loader

