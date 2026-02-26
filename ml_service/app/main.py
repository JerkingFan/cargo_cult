"""FastAPI сервис для ML-предсказаний времени проезда, трафика и разгрузки"""
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Dict, Any, Optional, List
import os
import logging
import uuid

logger = logging.getLogger(__name__)

from app.models import get_model_loader
from app.algorithmic_chat import get_algorithmic_chat

# Lazy import llama_service - только если не используется алгоритмический чат
llama_service = None
def get_llama_service_if_needed():
    """Импортирует llama_service только если нужно"""
    global llama_service
    if llama_service is None:
        try:
            from app.llama_service import get_llama_service
            llama_service = get_llama_service()
        except ImportError as e:
            logger.warning(f"⚠️ Не удалось импортировать llama_service: {e}")
            raise
    return llama_service

app = FastAPI(
    title="ML Route Optimization Service",
    version="1.0.0",
    description="""
    ML предсказания для оптимизации маршрутов.
    
    ## Возможности
    
    * Предсказание времени проезда
    * Предсказание уровня трафика
    * Предсказание времени разгрузки
    * Чат с использованием Llama-2 или алгоритмический режим
    
    ## Кэширование
    
    Результаты предсказаний кэшируются в Redis для ускорения повторных запросов.
    
    ## Асинхронная обработка
    
    Поддерживается асинхронная обработка через RabbitMQ для длительных операций.
    """,
    docs_url="/api-docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    contact={
        "name": "Cargo Cult",
        "email": "support@cargocult.com",
    },
    license_info={
        "name": "MIT",
        "url": "https://opensource.org/licenses/MIT",
    },
    tags_metadata=[
        {
            "name": "Predictions",
            "description": "ML предсказания времени проезда, трафика и разгрузки",
        },
        {
            "name": "Async Predictions",
            "description": "Асинхронные предсказания через RabbitMQ",
        },
        {
            "name": "Chat",
            "description": "Чат с использованием Llama-2 или алгоритмический режим",
        },
        {
            "name": "Health",
            "description": "Проверка работоспособности сервиса",
        },
    ],
)

# Настройка CORS для работы с фронтендом
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # В продакшене лучше указать конкретные домены
    allow_credentials=True,
    allow_methods=["*"],  # Разрешаем все методы (GET, POST, OPTIONS и т.д.)
    allow_headers=["*"],  # Разрешаем все заголовки
)

# Загружаем модели при старте
try:
    loader = get_model_loader()
    models_loaded = True
except Exception as e:
    print(f"⚠️ Ошибка загрузки моделей: {e}")
    loader = None
    models_loaded = False

# Инициализируем алгоритмический чат (без моделей)
algorithmic_chat = get_algorithmic_chat()
use_algorithmic_chat = os.getenv("USE_ALGORITHMIC_CHAT", "false").lower() == "true"

# Инициализируем Llama сервис только если не используется алгоритмический чат
llama_service = None
llama_loaded = False
if not use_algorithmic_chat:
    try:
        llama_service = get_llama_service_if_needed()
    except ImportError as e:
        logger.warning(f"⚠️ Не удалось импортировать llama_service: {e}")
        logger.warning("💡 Переключение на алгоритмический чат")
        use_algorithmic_chat = True


class TravelTimeRequest(BaseModel):
    """Запрос для предсказания времени проезда"""
    segment_length_km: float = Field(..., description="Длина сегмента в километрах", gt=0)
    speed_limit_kmh: float = Field(..., description="Ограничение скорости в км/ч", gt=0)
    temperature: float = Field(20.0, description="Температура воздуха в градусах Цельсия")
    snow_depth_cm: float = Field(0.0, description="Глубина снега в сантиметрах", ge=0)
    traffic_level: Optional[float] = Field(None, description="Уровень трафика (0-1), если None, вычисляется автоматически", ge=0, le=1)
    lanes_count: int = Field(2, description="Количество полос", gt=0)
    visibility_km: float = Field(10.0, description="Видимость в километрах", gt=0)
    weather_condition: str = Field("clear", description="Погодные условия", examples=["clear", "rain", "snow", "fog"])
    time_of_day_category: str = Field("day", description="Категория времени суток", examples=["day", "night", "morning_peak", "evening_peak"])
    road_type: str = Field("avenue", description="Тип дороги", examples=["avenue", "highway", "street"])
    hour: Optional[int] = Field(None, description="Час дня (0-23) для авто-вычисления traffic_level и time_of_day_category", ge=0, le=23)
    day_of_week: int = Field(0, description="День недели (0=понедельник, 5-6=выходные)", ge=0, le=6)
    
    class Config:
        json_schema_extra = {
            "example": {
                "segment_length_km": 5.5,
                "speed_limit_kmh": 60.0,
                "temperature": 20.0,
                "snow_depth_cm": 0.0,
                "lanes_count": 2,
                "visibility_km": 10.0,
                "weather_condition": "clear",
                "time_of_day_category": "day",
                "road_type": "avenue",
                "hour": 12,
                "day_of_week": 0
            }
        }


class TrafficRequest(BaseModel):
    """Запрос для предсказания уровня трафика"""
    segment_length_km: float = Field(..., description="Длина сегмента в километрах", gt=0)
    speed_limit_kmh: float = Field(..., description="Ограничение скорости в км/ч", gt=0)
    lanes_count: int = Field(2, description="Количество полос", gt=0)
    hour: int = Field(12, description="Час дня (0-23)", ge=0, le=23)
    traffic_multiplier: float = Field(1.0, description="Множитель трафика", gt=0)
    is_weekend: int = Field(0, description="Выходной день (0 или 1)", ge=0, le=1)
    road_type: str = Field("avenue", description="Тип дороги", examples=["avenue", "highway", "street"])
    time_category: Optional[str] = Field(None, description="Категория времени, автоматически по hour, если не указано", examples=["night", "morning_peak", "evening_peak", "day"])
    
    class Config:
        json_schema_extra = {
            "example": {
                "segment_length_km": 5.5,
                "speed_limit_kmh": 60.0,
                "lanes_count": 2,
                "hour": 12,
                "traffic_multiplier": 1.0,
                "is_weekend": 0,
                "road_type": "avenue"
            }
        }


class UnloadingTimeRequest(BaseModel):
    """Запрос для предсказания времени разгрузки"""
    cargo_weight_kg: float = Field(..., description="Вес груза в килограммах", gt=0)
    cargo_volume_m3: float = Field(..., description="Объем груза в м³", gt=0)
    hour_of_day: int = Field(12, description="Час дня (0-23)", ge=0, le=23)
    floor_number: int = Field(1, description="Номер этажа", ge=0)
    location_type: str = Field("residential_building", description="Тип локации", examples=["residential_building", "warehouse", "office", "shop"])
    cargo_type: str = Field("general", description="Тип груза", examples=["general", "fragile", "hazardous", "food"])
    weather_condition: str = Field("clear", description="Погодные условия", examples=["clear", "rain", "snow", "fog"])
    parking_type: str = Field("street", description="Тип парковки", examples=["street", "parking_lot", "garage"])
    security_check_required: bool = Field(False, description="Требуется ли проверка безопасности")
    elevator_available: bool = Field(False, description="Доступен ли лифт")
    assistance_required: bool = Field(False, description="Требуется ли помощь при разгрузке")
    
    class Config:
        json_schema_extra = {
            "example": {
                "cargo_weight_kg": 50.5,
                "cargo_volume_m3": 2.5,
                "hour_of_day": 12,
                "floor_number": 1,
                "location_type": "residential_building",
                "cargo_type": "general",
                "weather_condition": "clear",
                "parking_type": "street",
                "security_check_required": False,
                "elevator_available": False,
                "assistance_required": False
            }
        }


class ChatMessage(BaseModel):
    """Сообщение в чате"""
    role: str  # "user", "assistant", "system"
    content: str


class ChatRequest(BaseModel):
    """Запрос для генерации ответа через Llama-2"""
    messages: List[ChatMessage] = Field(..., description="Список сообщений в формате чата")
    max_new_tokens: int = Field(100, ge=1, le=1000, description="Максимальное количество токенов")
    temperature: float = Field(0.7, ge=0.0, le=2.0, description="Температура генерации")
    top_p: float = Field(0.9, ge=0.0, le=1.0, description="Top-p sampling параметр")
    do_sample: bool = Field(True, description="Использовать ли sampling")


def _get_time_category(hour: int) -> str:
    """Получить категорию времени суток"""
    if 0 <= hour < 5:
        return 'night'
    elif 5 <= hour < 7:
        return 'early_morning'
    elif 7 <= hour < 10:
        return 'morning_peak'
    elif 10 <= hour < 12:
        return 'late_morning'
    elif 12 <= hour < 14:
        return 'lunch'
    elif 14 <= hour < 16:
        return 'afternoon'
    elif 16 <= hour < 19:
        return 'evening_peak'
    elif 19 <= hour < 21:
        return 'early_evening'
    else:
        return 'late_evening'


@app.get("/health", tags=["Health"])
async def health():
    """
    Проверка работоспособности сервиса
    
    Возвращает статус загруженных моделей и доступных сервисов.
    """
    llama_loaded_status = False
    if llama_service is not None:
        try:
            llama_loaded_status = llama_service.is_loaded
        except:
            pass
    
    # Проверка Redis
    redis_status = False
    try:
        from app.cache.redis_cache import get_redis_client
        client = get_redis_client()
        if client:
            client.ping()
            redis_status = True
    except:
        pass
    
    # Проверка RabbitMQ
    rabbitmq_status = False
    try:
        from app.queue.ml_queue import get_rabbitmq_connection
        conn, ch = get_rabbitmq_connection()
        if conn and not conn.is_closed:
            rabbitmq_status = True
    except:
        pass
    
    return {
        "status": "ok" if models_loaded else "error",
        "models_loaded": models_loaded,
        "models": list(loader.models.keys()) if loader else [],
        "llama_loaded": llama_loaded_status,
        "chat_mode": "algorithmic" if use_algorithmic_chat else "llama",
        "redis_connected": redis_status,
        "rabbitmq_connected": rabbitmq_status,
        "version": "1.0.0"
    }


@app.post("/v1/predict/travel_time", tags=["Predictions"])
async def predict_travel_time(request: TravelTimeRequest):
    """
    Предсказание времени проезда в минутах
    
    - **segment_length_km**: Длина сегмента в километрах
    - **speed_limit_kmh**: Ограничение скорости в км/ч
    - **temperature**: Температура воздуха (по умолчанию 20°C)
    - **traffic_level**: Уровень трафика (0-1), если не указан, вычисляется автоматически
    - **hour**: Час дня (0-23) для авто-вычисления traffic_level
    """
    if not models_loaded:
        raise HTTPException(status_code=503, detail="Модели не загружены")
    
    try:
        from app.cache.redis_cache import get_cached_prediction, set_cached_prediction
        
        features = request.dict()
        
        # Проверка кэша
        cached = await get_cached_prediction("travel_time", features)
        if cached:
            return cached
        
        # Если traffic_level не указан, вычисляем через traffic модель
        if features.get('traffic_level') is None:
            hour = features.get('hour', 12)
            time_category = _get_time_category(hour)
            
            traffic_features = {
                'segment_length_km': features['segment_length_km'],
                'speed_limit_kmh': features['speed_limit_kmh'],
                'lanes_count': features['lanes_count'],
                'hour': hour,
                'traffic_multiplier': 1.0,
                'is_weekend': 1 if features.get('day_of_week', 0) >= 5 else 0,
                'road_type': features['road_type'],
                'time_category': time_category
            }
            
            features['traffic_level'] = loader.predict_traffic_level(traffic_features)
        
        # Если time_of_day_category не указан, вычисляем по hour
        if features.get('time_of_day_category') == 'day' and features.get('hour') is not None:
            features['time_of_day_category'] = _get_time_category(features['hour'])
        
        # Убираем вспомогательные поля
        for key in ['hour', 'day_of_week']:
            features.pop(key, None)
        
        travel_time = loader.predict_travel_time(features)
        
        result = {
            "travel_time_minutes": round(travel_time, 2),
            "features_used": features
        }
        
        # Сохранение в кэш
        await set_cached_prediction("travel_time", request.dict(), result, ttl=3600)
        
        return result
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ошибка предсказания: {str(e)}")


@app.post(
    "/v1/predict/traffic",
    tags=["Predictions"],
    summary="Предсказание уровня трафика",
    description="Предсказывает уровень трафика (0-1) на сегменте маршрута с учетом времени суток, дня недели и типа дороги",
    response_description="Уровень трафика (0-1) и использованные признаки"
)
async def predict_traffic(request: TrafficRequest):
    """
    Предсказание уровня трафика (0-1)
    
    Использует ML модель для предсказания уровня трафика с учетом:
    - Длины сегмента и ограничения скорости
    - Времени суток (час дня)
    - Дня недели (выходной/будний)
    - Типа дороги
    
    Результаты кэшируются в Redis для ускорения повторных запросов.
    """
    if not models_loaded:
        raise HTTPException(status_code=503, detail="Модели не загружены")
    
    try:
        from app.cache.redis_cache import get_cached_prediction, set_cached_prediction
        
        features = request.dict()
        
        # Проверка кэша
        cached = await get_cached_prediction("traffic", features)
        if cached:
            return cached
        
        # Если time_category не указан, вычисляем по hour
        if features.get('time_category') is None:
            features['time_category'] = _get_time_category(features['hour'])
        
        traffic_level = loader.predict_traffic_level(features)
        
        result = {
            "traffic_level": round(traffic_level, 3),
            "features_used": features
        }
        
        # Сохранение в кэш
        await set_cached_prediction("traffic", request.dict(), result, ttl=3600)
        
        return result
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ошибка предсказания: {str(e)}")


@app.post(
    "/v1/predict/unloading_time",
    tags=["Predictions"],
    summary="Предсказание времени разгрузки",
    description="Предсказывает время разгрузки груза в минутах с учетом веса, объема, этажа, типа локации и других факторов",
    response_description="Время разгрузки в минутах и использованные признаки"
)
async def predict_unloading_time(request: UnloadingTimeRequest):
    """
    Предсказание времени разгрузки в минутах
    
    Использует ML модель для предсказания времени разгрузки с учетом:
    - Веса и объема груза
    - Номера этажа и наличия лифта
    - Типа локации и парковки
    - Погодных условий
    - Требований безопасности и необходимости помощи
    
    Результаты кэшируются в Redis для ускорения повторных запросов.
    """
    if not models_loaded:
        raise HTTPException(status_code=503, detail="Модели не загружены")
    
    try:
        from app.cache.redis_cache import get_cached_prediction, set_cached_prediction
        
        features = request.dict()
        
        # Проверка кэша
        cached = await get_cached_prediction("unloading_time", features)
        if cached:
            return cached
        
        unloading_time = loader.predict_unloading_time(features)
        
        result = {
            "unloading_time_minutes": round(unloading_time, 2),
            "features_used": features
        }
        
        # Сохранение в кэш
        await set_cached_prediction("unloading_time", request.dict(), result, ttl=3600)
        
        return result
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ошибка предсказания: {str(e)}")


@app.post("/v1/chat", tags=["Chat"])
async def chat(request: ChatRequest):
    """
    Генерация ответа через Llama-2-7b-chat-hf или алгоритмический чат
    
    Используйте переменную окружения USE_ALGORITHMIC_CHAT=true для алгоритмического режима
    
    - **messages**: Список сообщений в формате чата
    - **max_new_tokens**: Максимальное количество токенов в ответе
    - **temperature**: Температура генерации (0.0-1.0)
    - **top_p**: Top-p sampling параметр
    - **do_sample**: Использовать ли sampling
    """
    global llama_loaded, use_algorithmic_chat
    
    # Проверяем, использовать ли алгоритмический чат
    if use_algorithmic_chat:
        try:
            # Конвертируем сообщения в нужный формат
            messages = [
                {"role": msg.role, "content": msg.content}
                for msg in request.messages
            ]
            
            # Генерируем ответ алгоритмически
            response = algorithmic_chat.generate_response(
                messages=messages,
                max_new_tokens=request.max_new_tokens,
                temperature=request.temperature,
                top_p=request.top_p,
                do_sample=request.do_sample
            )
            
            return {
                "response": response,
                "model": "algorithmic-chat",
                "mode": "rule-based"
            }
        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"Ошибка генерации ответа: {str(e)}"
            )
    
    # Используем Llama модель
    # Получаем сервис если еще не получен
    if llama_service is None:
        try:
            llama_service = get_llama_service_if_needed()
        except ImportError as e:
            raise HTTPException(
                status_code=503,
                detail=f"Llama модель недоступна: {str(e)}. Используйте алгоритмический чат: USE_ALGORITHMIC_CHAT=true"
            )
    
    # Загружаем модель при первом запросе, если еще не загружена
    if not llama_service.is_loaded:
        try:
            llama_service.load_model()
            llama_loaded = True
        except Exception as e:
            raise HTTPException(
                status_code=503,
                detail=f"Ошибка загрузки модели Llama-2: {str(e)}"
            )
    
    try:
        # Конвертируем сообщения в нужный формат
        messages = [
            {"role": msg.role, "content": msg.content}
            for msg in request.messages
        ]
        
        # Генерируем ответ
        response = llama_service.generate_response(
            messages=messages,
            max_new_tokens=request.max_new_tokens,
            temperature=request.temperature,
            top_p=request.top_p,
            do_sample=request.do_sample
        )
        
        return {
            "response": response,
            "model": "meta-llama/Llama-2-7b-chat-hf"
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Ошибка генерации ответа: {str(e)}"
        )


@app.post(
    "/v1/predict/async/travel_time",
    tags=["Async Predictions"],
    summary="Асинхронное предсказание времени проезда",
    description="Отправляет задачу предсказания времени проезда в очередь RabbitMQ для асинхронной обработки",
    response_description="ID запроса для отслеживания статуса"
)
async def predict_travel_time_async(request: TravelTimeRequest, background_tasks: BackgroundTasks):
    """
    Асинхронное предсказание времени проезда (через RabbitMQ)
    
    Публикует задачу предсказания в очередь RabbitMQ и возвращает request_id.
    Статус выполнения можно проверить через эндпоинт /v1/predict/status/{request_id}.
    
    Используется для длительных операций, чтобы не блокировать клиента.
    """
    try:
        from app.queue.ml_queue import publish_prediction_task
        from app.cache.redis_cache import set_prediction_status
        
        request_id = f"req-{uuid.uuid4().hex[:12]}"
        
        # Устанавливаем статус "pending"
        await set_prediction_status(request_id, "pending")
        
        # Публикуем задачу в очередь (синхронная функция)
        published = publish_prediction_task("travel_time", request_id, request.dict())
        
        if not published:
            await set_prediction_status(request_id, "error", error="Failed to publish task")
            raise HTTPException(status_code=500, detail="Failed to queue prediction task")
        
        return {
            "request_id": request_id,
            "status": "pending",
            "message": "Prediction task queued"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error: {str(e)}")

@app.get(
    "/v1/predict/status/{request_id}",
    tags=["Async Predictions"],
    summary="Получить статус задачи предсказания",
    description="Возвращает текущий статус асинхронной задачи предсказания",
    response_description="Статус задачи (pending, processing, completed, error) и результат, если готов"
)
async def get_prediction_status(request_id: str):
    """
    Получить статус задачи предсказания
    
    Возвращает статус асинхронной задачи предсказания:
    - **pending**: Задача в очереди
    - **processing**: Задача обрабатывается
    - **completed**: Задача выполнена, результат доступен
    - **error**: Произошла ошибка при обработке
    
    - **request_id**: ID запроса, полученный при асинхронном предсказании
    """
    try:
        from app.cache.redis_cache import get_prediction_status
        
        status = await get_prediction_status(request_id)
        
        if not status:
            raise HTTPException(status_code=404, detail="Prediction request not found")
        
        return status
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error: {str(e)}")

# Запуск consumer для RabbitMQ при старте (в фоновом режиме)
def start_ml_consumer():
    """Запуск consumer для обработки задач из очереди"""
    try:
        from app.queue.ml_queue import consume_prediction_tasks
        from app.models import get_model_loader
        import asyncio
        
        def handle_prediction_task(task: Dict[str, Any]):
            """Обработка задачи предсказания (синхронная функция)"""
            request_id = task.get("request_id")
            prediction_type = task.get("prediction_type")
            features = task.get("features")
            
            from app.cache.redis_cache import set_prediction_status
            from app.queue.ml_queue import publish_prediction_result
            
            try:
                # Устанавливаем статус "processing"
                asyncio.run(set_prediction_status(request_id, "processing"))
                
                # Выполняем предсказание в зависимости от типа
                if prediction_type == "travel_time":
                    # Логика предсказания времени проезда
                    if not models_loaded or not loader:
                        raise ValueError("Models not loaded")
                    
                    # Подготовка признаков
                    pred_features = features.copy()
                    if pred_features.get('traffic_level') is None:
                        hour = pred_features.get('hour', 12)
                        time_category = _get_time_category(hour)
                        traffic_features = {
                            'segment_length_km': pred_features['segment_length_km'],
                            'speed_limit_kmh': pred_features['speed_limit_kmh'],
                            'lanes_count': pred_features.get('lanes_count', 2),
                            'hour': hour,
                            'traffic_multiplier': 1.0,
                            'is_weekend': 1 if pred_features.get('day_of_week', 0) >= 5 else 0,
                            'road_type': pred_features.get('road_type', 'avenue'),
                            'time_category': time_category
                        }
                        pred_features['traffic_level'] = loader.predict_traffic_level(traffic_features)
                    
                    if pred_features.get('time_of_day_category') == 'day' and pred_features.get('hour') is not None:
                        pred_features['time_of_day_category'] = _get_time_category(pred_features['hour'])
                    
                    for key in ['hour', 'day_of_week']:
                        pred_features.pop(key, None)
                    
                    travel_time = loader.predict_travel_time(pred_features)
                    result = {
                        "travel_time_minutes": round(travel_time, 2),
                        "features_used": pred_features
                    }
                    
                elif prediction_type == "traffic":
                    if not models_loaded or not loader:
                        raise ValueError("Models not loaded")
                    
                    pred_features = features.copy()
                    if pred_features.get('time_category') is None:
                        pred_features['time_category'] = _get_time_category(pred_features.get('hour', 12))
                    
                    traffic_level = loader.predict_traffic_level(pred_features)
                    result = {
                        "traffic_level": round(traffic_level, 3),
                        "features_used": pred_features
                    }
                    
                elif prediction_type == "unloading_time":
                    if not models_loaded or not loader:
                        raise ValueError("Models not loaded")
                    
                    unloading_time = loader.predict_unloading_time(features)
                    result = {
                        "unloading_time_minutes": round(unloading_time, 2),
                        "features_used": features
                    }
                else:
                    raise ValueError(f"Unknown prediction type: {prediction_type}")
                
                # Сохраняем результат
                asyncio.run(set_prediction_status(request_id, "completed", result=result))
                publish_prediction_result(request_id, result)
                
            except Exception as e:
                logger.error(f"Error processing prediction task {request_id}: {e}")
                asyncio.run(set_prediction_status(request_id, "error", error=str(e)))
        
        # Запускаем consumer в отдельном потоке
        import threading
        thread = threading.Thread(target=lambda: consume_prediction_tasks(handle_prediction_task), daemon=True)
        thread.start()
        logger.info("ML prediction consumer started")
    except Exception as e:
        logger.warning(f"Failed to start ML consumer: {e}")

@app.on_event("startup")
async def startup_event():
    """Инициализация при старте приложения"""
    start_ml_consumer()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8008)

