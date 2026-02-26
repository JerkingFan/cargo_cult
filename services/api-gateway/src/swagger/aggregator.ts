/**
 * Агрегатор OpenAPI схем из всех микросервисов
 */
import axios, { AxiosInstance } from 'axios';
import { SERVICE_URLS } from '../config/services';
import { logger } from '../middleware/logger';

interface ServiceSchema {
  service: string;
  url: string;
  schema: any;
  error?: string;
}

interface AggregatedSchema {
  openapi: string;
  info: any;
  servers: any[];
  tags: any[];
  paths: any;
  components: any;
}

// Кэш для схем
let cachedSchemas: Map<string, { schema: any; timestamp: number }> = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 минут

/**
 * Получение OpenAPI схемы из сервиса
 */
async function fetchServiceSchema(
  serviceName: string,
  serviceUrl: string,
  openapiPath: string = '/openapi.json'
): Promise<any> {
  const cacheKey = `${serviceName}:${serviceUrl}`;
  const cached = cachedSchemas.get(cacheKey);
  
  // Проверка кэша
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    logger.info(`Using cached schema for ${serviceName}`);
    return cached.schema;
  }

  try {
    const axiosInstance: AxiosInstance = axios.create({
      timeout: 5000,
      validateStatus: () => true, // Не выбрасывать ошибки для любых статусов
    });

    const response = await axiosInstance.get(`${serviceUrl}${openapiPath}`);
    
    if (response.status === 200 && response.data) {
      // Сохраняем в кэш
      cachedSchemas.set(cacheKey, {
        schema: response.data,
        timestamp: Date.now(),
      });
      
      logger.info(`Successfully fetched schema from ${serviceName}`);
      return response.data;
    } else {
      logger.warn(`Failed to fetch schema from ${serviceName}: Status ${response.status}`);
      return null;
    }
  } catch (error: any) {
    logger.error(`Error fetching schema from ${serviceName}: ${error.message}`);
    return null;
  }
}

/**
 * Преобразование путей для агрегации
 */
function transformPaths(serviceName: string, paths: any, basePath: string = ''): any {
  const transformed: any = {};
  
  for (const [path, methods] of Object.entries(paths)) {
    // Добавляем префикс сервиса к путям
    const transformedPath = basePath ? `${basePath}${path}` : path;
    transformed[transformedPath] = methods;
    
    // Обновляем теги для группировки по сервисам
    if (methods && typeof methods === 'object') {
      for (const [method, operation] of Object.entries(methods)) {
        if (operation && typeof operation === 'object' && 'tags' in operation) {
          const tags = (operation as any).tags || [];
          (operation as any).tags = tags.map((tag: string) => `${serviceName}: ${tag}`);
        }
      }
    }
  }
  
  return transformed;
}

/**
 * Объединение компонентов схем
 */
function mergeComponents(components: any[]): any {
  const merged: any = {
    schemas: {},
    securitySchemes: {},
    parameters: {},
    responses: {},
    requestBodies: {},
    headers: {},
  };

  for (const component of components) {
    if (!component) continue;

    // Объединение schemas
    if (component.schemas) {
      Object.assign(merged.schemas, component.schemas);
    }

    // Объединение securitySchemes
    if (component.securitySchemes) {
      Object.assign(merged.securitySchemes, component.securitySchemes);
    }

    // Объединение остальных компонентов
    ['parameters', 'responses', 'requestBodies', 'headers'].forEach((key) => {
      if (component[key]) {
        Object.assign(merged[key], component[key]);
      }
    });
  }

  return merged;
}

/**
 * Агрегация схем из всех микросервисов
 */
export async function aggregateSchemas(): Promise<AggregatedSchema> {
  const serviceSchemas: ServiceSchema[] = [];
  
  // Конфигурация сервисов и их OpenAPI путей
  const servicesConfig = [
    {
      name: 'ML Service',
      url: SERVICE_URLS.ML_SERVICE,
      openapiPath: '/openapi.json',
      basePath: '/api/ml',
    },
    // Добавляем другие сервисы по мере их реализации OpenAPI
    // Пока только ML Service имеет OpenAPI схему
    // {
    //   name: 'Route Optimization',
    //   url: SERVICE_URLS.ROUTE_OPTIMIZATION,
    //   openapiPath: '/openapi.json',
    //   basePath: '/api/optimization',
    // },
  ];

  // Получаем схемы из всех сервисов параллельно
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

  // Базовая схема API Gateway
  const baseSchema: AggregatedSchema = {
    openapi: '3.0.0',
    info: {
      title: 'Cargo Cult API - Unified Documentation',
      version: '1.0.0',
      description: 'Агрегированная документация всех микросервисов Cargo Cult',
      contact: {
        name: 'Cargo Cult',
        email: 'support@cargocult.com',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: process.env.API_BASE_URL || 'http://localhost:3000',
        description: 'Development server',
      },
      {
        url: 'http://api-gateway:3000',
        description: 'Docker internal',
      },
    ],
    tags: [],
    paths: {},
    components: {
      schemas: {},
      securitySchemes: {},
    },
  };

  // Агрегируем схемы
  const allTags: Set<string> = new Set();
  const allPaths: any = {};
  const allComponents: any[] = [];

  for (const result of results) {
    if (!result.schema) {
      logger.warn(`Skipping ${result.service} - no schema available`);
      continue;
    }

    // Добавляем теги
    if (result.schema.tags) {
      result.schema.tags.forEach((tag: any) => {
        const tagName = typeof tag === 'string' ? tag : tag.name;
        allTags.add(`${result.service}: ${tagName}`);
      });
    }

    // Добавляем пути
    if (result.schema.paths) {
      const transformedPaths = transformPaths(result.service, result.schema.paths, result.basePath);
      Object.assign(allPaths, transformedPaths);
    }

    // Добавляем компоненты
    if (result.schema.components) {
      allComponents.push(result.schema.components);
    }
  }

  // Объединяем все
  baseSchema.tags = Array.from(allTags).map((tag) => ({
    name: tag,
    description: `API из сервиса ${tag.split(':')[0]}`,
  }));

  // Добавляем теги для API Gateway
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

