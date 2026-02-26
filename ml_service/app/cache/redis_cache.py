"""
Кэширование результатов ML предсказаний через Redis
"""
import json
import os
import logging
from typing import Optional, Any, Dict

logger = logging.getLogger(__name__)

redis_client = None

def get_redis_client():
    """Получение Redis клиента"""
    global redis_client
    if redis_client is not None:
        return redis_client
    
    try:
        import redis
        redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
        redis_client = redis.from_url(redis_url, decode_responses=True)
        # Проверка подключения
        redis_client.ping()
        logger.info("Redis client connected")
        return redis_client
    except ImportError:
        logger.warning("Redis not installed, caching disabled")
        return None
    except Exception as e:
        logger.warning(f"Redis connection error: {e}, caching disabled")
        return None

def generate_cache_key(prediction_type: str, features: Dict[str, Any]) -> str:
    """Генерация ключа кэша для предсказания"""
    # Создаем хеш из типа предсказания и признаков
    features_str = json.dumps(features, sort_keys=True)
    import hashlib
    features_hash = hashlib.md5(features_str.encode()).hexdigest()[:16]
    return f"ml:prediction:{prediction_type}:{features_hash}"

async def get_cached_prediction(prediction_type: str, features: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Получить предсказание из кэша"""
    client = get_redis_client()
    if not client:
        return None
    
    try:
        cache_key = generate_cache_key(prediction_type, features)
        cached = client.get(cache_key)
        if cached:
            logger.info(f"Cache hit for {prediction_type}")
            return json.loads(cached)
        return None
    except Exception as e:
        logger.error(f"Redis get error: {e}")
        return None

async def set_cached_prediction(
    prediction_type: str,
    features: Dict[str, Any],
    result: Dict[str, Any],
    ttl: int = 3600
) -> bool:
    """Сохранить предсказание в кэш"""
    client = get_redis_client()
    if not client:
        return False
    
    try:
        cache_key = generate_cache_key(prediction_type, features)
        client.setex(cache_key, ttl, json.dumps(result))
        logger.info(f"Cached prediction for {prediction_type}")
        return True
    except Exception as e:
        logger.error(f"Redis set error: {e}")
        return False

async def get_prediction_status(request_id: str) -> Optional[Dict[str, Any]]:
    """Получить статус задачи предсказания"""
    client = get_redis_client()
    if not client:
        return None
    
    try:
        key = f"ml:prediction:status:{request_id}"
        cached = client.get(key)
        if cached:
            return json.loads(cached)
        return None
    except Exception as e:
        logger.error(f"Redis get_prediction_status error: {e}")
        return None

async def set_prediction_status(
    request_id: str,
    status: str,
    result: Optional[Dict[str, Any]] = None,
    error: Optional[str] = None
) -> bool:
    """Сохранить статус задачи предсказания"""
    client = get_redis_client()
    if not client:
        return False
    
    try:
        key = f"ml:prediction:status:{request_id}"
        data = {
            "status": status,
            "result": result,
            "error": error,
            "timestamp": None
        }
        import datetime
        data["timestamp"] = datetime.datetime.now().isoformat()
        client.setex(key, 3600, json.dumps(data))  # TTL 1 час
        return True
    except Exception as e:
        logger.error(f"Redis set_prediction_status error: {e}")
        return False

