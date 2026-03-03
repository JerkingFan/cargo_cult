# API-контракты Cargo Cult

Единый источник истины для формата запросов/ответов API.

## Файлы

- **openapi.yaml** — OpenAPI 3.0 описание всех эндпоинтов (delivery-points, vehicles, routes, optimization) и схем (DeliveryPoint, Vehicle, Route, OptimizationRequest/Result и т.д.).

## Использование

1. **API Gateway** при старте загружает `openapi.yaml` и объединяет его с живыми схемами сервисов (например, ML Service). Документация доступна по адресу `/api-docs` и `/openapi.json`.

2. **Генерация TypeScript-типов** (в корне репозитория):
   ```bash
   npm run contracts:generate
   ```
   Типы попадают в `shared/contracts/api-types.ts` и реэкспортируются из `shared/contracts/index.ts`.

3. **Использование типов в коде**:
   - В микросервисах (через `shared`): `import type { DeliveryPoint, Vehicle } from '../../shared/contracts';`
   - Во фронтенде: добавить в `tsconfig.json` путь `"shared/*": ["shared/*"]` и импортировать `import type { DeliveryPoint } from 'shared/contracts';`

## Изменение контракта

1. Отредактировать `contracts/openapi.yaml`.
2. Запустить `npm run contracts:generate`.
3. При необходимости обновить реализацию в сервисах и фронте по новым типам.
4. Пересобрать образ API Gateway (в образ копируется папка `contracts/`).

## Согласованность

- Бэкенд-сервисы (delivery-points, vehicles, route-optimization, routing) должны следовать контракту; форматы запросов/ответов описаны в `openapi.yaml`.
- ML Service документирует свой API сам (FastAPI OpenAPI); Gateway подмешивает его схему к общему документу.
