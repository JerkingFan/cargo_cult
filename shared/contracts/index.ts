/**
 * API-контракты Cargo Cult (OpenAPI → TypeScript).
 * Источник истины: contracts/openapi.yaml
 * Регенерация: npm run contracts:generate (в корне репозитория)
 */
export type { paths, components } from './api-types';

import type { components } from './api-types';

export type DeliveryPoint = components['schemas']['DeliveryPoint'];
export type CreateDeliveryPoint = components['schemas']['CreateDeliveryPoint'];
export type UpdateDeliveryPoint = components['schemas']['UpdateDeliveryPoint'];

export type Vehicle = components['schemas']['Vehicle'];
export type CreateVehicle = components['schemas']['CreateVehicle'];
export type UpdateVehicle = components['schemas']['UpdateVehicle'];

export type Route = components['schemas']['Route'];
export type OptimizationRequest = components['schemas']['OptimizationRequest'];
export type OptimizationResult = components['schemas']['OptimizationResult'];
export type Error = components['schemas']['Error'];
