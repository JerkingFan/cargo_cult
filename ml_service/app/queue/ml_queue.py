"""
Интеграция с RabbitMQ для асинхронных ML предсказаний
"""
import json
import os
import logging
from typing import Dict, Any, Callable, Optional

logger = logging.getLogger(__name__)

connection = None
channel = None

def get_rabbitmq_connection():
    """Получение подключения к RabbitMQ"""
    global connection, channel
    if connection and not connection.is_closed:
        return connection, channel
    
    try:
        import pika
        rabbitmq_url = os.getenv("RABBITMQ_URL", "amqp://cargo:cargo123@localhost:5672")
        params = pika.URLParameters(rabbitmq_url)
        connection = pika.BlockingConnection(params)
        channel = connection.channel()
        
        # Объявление очереди
        channel.queue_declare(queue='ml.predictions', durable=True)
        channel.queue_declare(queue='ml.predictions.results', durable=True)
        
        logger.info("RabbitMQ connected")
        return connection, channel
    except ImportError:
        logger.warning("pika not installed, RabbitMQ disabled")
        return None, None
    except Exception as e:
        logger.warning(f"RabbitMQ connection error: {e}, RabbitMQ disabled")
        return None, None

def publish_prediction_task(
    prediction_type: str,
    request_id: str,
    features: Dict[str, Any]
) -> bool:
    """Публикация задачи предсказания в очередь"""
    conn, ch = get_rabbitmq_connection()
    if not ch:
        return False
    
    try:
        import pika
        task = {
            "request_id": request_id,
            "prediction_type": prediction_type,
            "features": features,
        }
        
        ch.basic_publish(
            exchange='',
            routing_key='ml.predictions',
            body=json.dumps(task),
            properties=pika.BasicProperties(
                delivery_mode=2,  # Сохранять сообщения на диск
                persistent=True
            )
        )
        
        logger.info(f"Published prediction task: {request_id}")
        return True
    except Exception as e:
        logger.error(f"Error publishing prediction task: {e}")
        return False

def consume_prediction_tasks(handler: Callable):
    """Подписка на задачи предсказаний из очереди"""
    conn, ch = get_rabbitmq_connection()
    if not ch:
        logger.warning("RabbitMQ not available, consumer not started")
        return
    
    def callback(ch, method, properties, body):
        try:
            task = json.loads(body)
            logger.info(f"Received prediction task: {task.get('request_id')}")
            
            # Выполняем обработку синхронно (handler должен быть синхронной функцией)
            handler(task)
            
            ch.basic_ack(delivery_tag=method.delivery_tag)
        except Exception as e:
            logger.error(f"Error processing prediction task: {e}")
            ch.basic_nack(delivery_tag=method.delivery_tag, requeue=True)
    
    ch.basic_qos(prefetch_count=1)  # Обрабатываем по одной задаче
    ch.basic_consume(queue='ml.predictions', on_message_callback=callback)
    
    logger.info("Started ML prediction consumer")
    ch.start_consuming()

def publish_prediction_result(
    request_id: str,
    result: Dict[str, Any]
) -> bool:
    """Публикация результата предсказания"""
    conn, ch = get_rabbitmq_connection()
    if not ch:
        return False
    
    try:
        import pika
        message = {
            "request_id": request_id,
            "result": result,
        }
        
        ch.basic_publish(
            exchange='',
            routing_key='ml.predictions.results',
            body=json.dumps(message),
            properties=pika.BasicProperties(
                delivery_mode=2,
                persistent=True
            )
        )
        
        logger.info(f"Published prediction result: {request_id}")
        return True
    except Exception as e:
        logger.error(f"Error publishing prediction result: {e}")
        return False

