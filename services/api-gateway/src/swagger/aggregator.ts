/**
 * Агрегатор OpenAPI схем: единый контракт (contracts/openapi.yaml) + схемы сервисов (ML и др.)
 */
import axios, { AxiosInstance } from 'axios';
import { SERVICE_URLS } from '../config/services';
import { logger } from '../middleware/logger';
import { loadContractSchema } from './contractLoader';

/** Схема OpenAPI от сервиса (структура может отличаться) */
export interface OpenApiSchema {
  openapi?: string;
  info?: { title?: string; version?: string; description?: string; [key: string]: unknown };
  servers?: Array<{ url: string; description?: string; [key: string]: unknown }>;
  tags?: Array<{ name: string; description?: string } | string>;
  paths?: Record<string, Record<string, unknown>>;
  components?: Record<string, unknown>;
  [key: string]: unknown;
}

interface AggregatedSchema {
  openapi: string;
  info: OpenApiSchema['info'];
  servers: NonNullable<OpenApiSchema['servers']>;
  tags: Array<{ name: string; description?: string }>;
  paths: Record<string, unknown>;
  components: Record<string, unknown>;
}

// Кэш для схем
let cachedSchemas = new Map<string, { schema: OpenApiSchema | null; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 минут

/**
 * Получение OpenAPI схемы из сервиса
 */
async function fetchServiceSchema(
  serviceName: string,
  serviceUrl: string,
  openapiPath: string = '/openapi.json'
): Promise<OpenApiSchema | null> {
  const cacheKey = `${serviceName}:${serviceUrl}`;
  const cached = cachedSchemas.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    logger.info(`Using cached schema for ${serviceName}`);
    return cached.schema;
  }

  try {
    const axiosInstance: AxiosInstance = axios.create({
      timeout: 5000,
      validateStatus: () => true,
    });

    const response = await axiosInstance.get<OpenApiSchema>(`${serviceUrl}${openapiPath}`);

    if (response.status === 200 && response.data) {
      cachedSchemas.set(cacheKey, {
        schema: response.data as OpenApiSchema,
        timestamp: Date.now(),
      });
      logger.info(`Successfully fetched schema from ${serviceName}`);
      return response.data as OpenApiSchema;
    }
    logger.warn(`Failed to fetch schema from ${serviceName}: Status ${response.status}`);
    return null;
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.error(`Error fetching schema from ${serviceName}: ${msg}`);
    return null;
  }
}

/**
 * Преобразование путей для агрегации
 */
function transformPaths(
  serviceName: string,
  paths: Record<string, Record<string, unknown>>,
  basePath: string = ''
): Record<string, Record<string, unknown>> {
  const transformed: Record<string, Record<string, unknown>> = {};

  for (const [path, methods] of Object.entries(paths)) {
    const transformedPath = basePath ? `${basePath}${path}` : path;
    const methodsCopy = methods && typeof methods === 'object' ? { ...methods } : {};
    if (methods && typeof methods === 'object') {
      for (const [method, operation] of Object.entries(methods)) {
        if (operation && typeof operation === 'object' && 'tags' in operation) {
          const op = operation as { tags?: string[] };
          const tags = op.tags ?? [];
          (methodsCopy as Record<string, unknown>)[method] = { ...operation, tags: tags.map((tag: string) => `${serviceName}: ${tag}`) };
        }
      }
    }
    transformed[transformedPath] = methodsCopy;
  }

  return transformed;
}

/**
 * Объединение компонентов схем
 */
function mergeComponents(components: Record<string, unknown>[]): Record<string, unknown> {
  const merged: Record<string, unknown> = {
    schemas: {},
    securitySchemes: {},
    parameters: {},
    responses: {},
    requestBodies: {},
    headers: {},
  };

  for (const component of components) {
    if (!component || typeof component !== 'object') continue;

    if (component.schemas && typeof component.schemas === 'object') {
      Object.assign(merged.schemas as object, component.schemas);
    }
    if (component.securitySchemes && typeof component.securitySchemes === 'object') {
      Object.assign(merged.securitySchemes as object, component.securitySchemes);
    }
    for (const key of ['parameters', 'responses', 'requestBodies', 'headers'] as const) {
      if (component[key] && typeof component[key] === 'object') {
        Object.assign((merged[key] as object) || {}, component[key] as object);
      }
    }
  }

  return merged;
}

/**
 * Агрегация: контракт (contracts/openapi.yaml) как база + схемы сервисов (ML и др.)
 */
export async function aggregateSchemas(): Promise<AggregatedSchema> {
  const contractSchema = loadContractSchema();

  const servicesConfig = [
    {
      name: 'ML Service',
      url: SERVICE_URLS.ML_SERVICE,
      openapiPath: '/openapi.json',
      basePath: '/api/ml',
    },
  ];

  const schemaPromises = servicesConfig.map(async (config) => {
    const schema = await fetchServiceSchema(config.name, config.url, config.openapiPath);
    return {
      service: config.name,
      url: config.url,
      schema,
      basePath: config.basePath,
    };
  });

  const results = await Promise.all(schemaPromises);

  const defaultInfo = {
    title: 'Cargo Cult API - Unified Documentation',
    version: '1.0.0',
    description: 'Агрегированная документация всех микросервисов Cargo Cult',
    contact: { name: 'Cargo Cult', email: 'support@cargocult.com' },
    license: { name: 'MIT', url: 'https://opensource.org/licenses/MIT' },
  };
  const defaultServers = [
    { url: process.env.API_BASE_URL || 'http://localhost:3000', description: 'Development server' },
    { url: 'http://api-gateway:3000', description: 'Docker internal' },
  ];

  const baseSchema: AggregatedSchema = {
    openapi: (contractSchema?.openapi as string) || '3.0.0',
    info: contractSchema?.info ?? defaultInfo,
    servers: (contractSchema?.servers?.length ? contractSchema.servers : defaultServers) as AggregatedSchema['servers'],
    tags: [],
    paths: contractSchema?.paths && typeof contractSchema.paths === 'object' ? { ...contractSchema.paths } : {},
    components: contractSchema?.components && typeof contractSchema.components === 'object'
      ? JSON.parse(JSON.stringify(contractSchema.components))
      : { schemas: {}, securitySchemes: {} },
  };

  const allTags: Set<string> = new Set();
  if (Array.isArray(contractSchema?.tags)) {
    for (const tag of contractSchema.tags) {
      const name = typeof tag === 'string' ? tag : (tag as { name?: string })?.name;
      if (name) allTags.add(name);
    }
  }

  const allPaths: Record<string, unknown> = { ...baseSchema.paths };
  const allComponents: Record<string, unknown>[] = [baseSchema.components];

  for (const result of results) {
    if (!result.schema) {
      logger.warn(`Skipping ${result.service} - no schema available`);
      continue;
    }
    if (result.schema.tags) {
      for (const tag of result.schema.tags) {
        const tagName = typeof tag === 'string' ? tag : (tag as { name?: string })?.name;
        if (tagName) allTags.add(`${result.service}: ${tagName}`);
      }
    }
    if (result.schema.paths && typeof result.schema.paths === 'object') {
      const transformed = transformPaths(result.service, result.schema.paths as Record<string, Record<string, unknown>>, result.basePath);
      Object.assign(allPaths, transformed);
    }
    if (result.schema.components && typeof result.schema.components === 'object') {
      allComponents.push(result.schema.components as Record<string, unknown>);
    }
  }

  baseSchema.tags = Array.from(allTags).map((tag) => ({
    name: tag,
    description: tag.includes(':') ? `API из сервиса ${tag.split(':')[0]}` : tag,
  }));
  baseSchema.tags.push(
    { name: 'API Gateway', description: 'Эндпоинты API Gateway' },
    { name: 'Delivery Points', description: 'Управление точками доставки' },
    { name: 'Vehicles', description: 'Управление транспортными средствами' },
    { name: 'Routes', description: 'Расчет маршрутов' },
    { name: 'Optimization', description: 'Оптимизация маршрутов' },
    { name: 'Health', description: 'Проверка работоспособности сервисов' }
  );
  baseSchema.paths = allPaths;
  baseSchema.components = mergeComponents(allComponents);

  return baseSchema;
}

/**
 * Очистка кэша схем
 */
export function clearSchemaCache(): void {
  cachedSchemas.clear();
  logger.info('Schema cache cleared');
}

/**
 * Получение информации о доступных сервисах
 */
export async function getServicesInfo(): Promise<any[]> {
  const servicesConfig = [
    { name: 'ML Service', url: SERVICE_URLS.ML_SERVICE, openapiPath: '/openapi.json' },
    { name: 'Route Optimization', url: SERVICE_URLS.ROUTE_OPTIMIZATION, openapiPath: '/openapi.json' },
    { name: 'Delivery Points', url: SERVICE_URLS.DELIVERY_POINTS, openapiPath: '/openapi.json' },
    { name: 'Vehicles', url: SERVICE_URLS.VEHICLES, openapiPath: '/openapi.json' },
    { name: 'Routing', url: SERVICE_URLS.ROUTING, openapiPath: '/openapi.json' },
  ];

  const info = await Promise.all(
    servicesConfig.map(async (config) => {
      try {
        const axiosInstance = axios.create({ timeout: 2000 });
        await axiosInstance.get(`${config.url}/health`);
        return {
          name: config.name,
          url: config.url,
          status: 'available',
          hasOpenAPI: true,
        };
      } catch (error) {
        return {
          name: config.name,
          url: config.url,
          status: 'unavailable',
          hasOpenAPI: false,
        };
      }
    })
  );

  return info;
}

