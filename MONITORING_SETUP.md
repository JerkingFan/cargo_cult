# Мониторинг Cargo Cult

## Обзор

Система использует Prometheus для сбора метрик и Grafana для визуализации.

## Компоненты

### Prometheus
- **Порт**: 9090
- **URL**: http://localhost:9090
- Собирает метрики со всех микросервисов каждые 15 секунд
- Хранит метрики 30 дней

### Grafana
- **Порт**: 3001
- **URL**: http://localhost:3001
- **Логин**: admin / admin123
- Визуализация метрик через дашборды

## Установка

```bash
# Запуск Prometheus + Grafana
docker-compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
```

## Метрики

### HTTP метрики
- `http_requests_total` - общее количество HTTP запросов
- `http_request_duration_seconds` - длительность HTTP запросов
- `http_request_errors_total` - количество ошибок

### Бизнес-метрики
- `optimization_requests_total` - количество запросов оптимизации
- `optimization_duration_seconds` - длительность оптимизации
- `cache_hits_total` / `cache_misses_total` - статистика кэша
- `queue_messages_published_total` / `queue_messages_consumed_total` - статистика очередей

### Системные метрики
- `process_cpu_user_seconds_total` - CPU использование
- `process_resident_memory_bytes` - использование памяти
- `nodejs_heap_size_total_bytes` - размер heap

## Эндпоинты метрик

Каждый сервис предоставляет эндпоинт `/metrics`:
- `http://localhost:3000/metrics` - API Gateway
- `http://localhost:3001/metrics` - Delivery Points
- `http://localhost:3002/metrics` - Vehicles
- `http://localhost:3003/metrics` - Route Optimization
- `http://localhost:3004/metrics` - Routing

## Health Checks

Все сервисы имеют эндпоинт `/health`:
- `http://localhost:3000/health` - API Gateway
- `http://localhost:3001/health` - Delivery Points
- `http://localhost:3002/health` - Vehicles
- `http://localhost:3003/health` - Route Optimization
- `http://localhost:3004/health` - Routing

## Дашборды Grafana

### Cargo Cult - Metrics Dashboard
Включает:
- HTTP Requests Rate
- HTTP Request Duration (p95)
- HTTP Errors Rate
- Optimization Requests
- Cache Hit Rate
- Queue Messages
- Memory Usage
- Node.js Process Metrics

## PromQL запросы

### Примеры запросов:

```promql
# RPS по сервисам
rate(http_requests_total[5m])

# P95 latency
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))

# Error rate
rate(http_request_errors_total[5m])

# Cache hit rate
rate(cache_hits_total[5m]) / (rate(cache_hits_total[5m]) + rate(cache_misses_total[5m]))

# Optimization requests
rate(optimization_requests_total[5m])
```

## Конфигурация

### Prometheus (`docker/prometheus/prometheus.yml`)
- Интервал сбора: 15 секунд
- Хранение: 30 дней
- Targets: все микросервисы

### Grafana (`docker/grafana/`)
- Автоматическая настройка datasource
- Автоматическая загрузка дашбордов

## Интеграция метрик в код

```typescript
import { 
  optimizationRequests, 
  optimizationDuration,
  cacheHits,
  cacheMisses 
} from '../../../shared/metrics';

// Увеличение счетчика
optimizationRequests.inc({ 
  service: 'route-optimization', 
  strategy: 'FAST', 
  status: 'success' 
});

// Измерение длительности
const timer = optimizationDuration.startTimer({ 
  service: 'route-optimization', 
  strategy: 'FAST' 
});
// ... выполнение операции ...
timer();

// Кэш
cacheHits.inc({ service: 'delivery-points', cache_type: 'redis' });
```

## Алерты (опционально)

Можно настроить алерты в Prometheus:
- Высокий error rate
- Медленные запросы
- Недоступность сервисов
- Высокое использование памяти

Пример конфигурации в `docker/prometheus/alerts.yml` (создать при необходимости).

