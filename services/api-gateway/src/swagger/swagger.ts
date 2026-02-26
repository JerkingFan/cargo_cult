import swaggerJsdoc from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Cargo Cult API',
      version: '1.0.0',
      description: 'API для оптимизации маршрутов доставки',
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
    tags: [
      {
        name: 'Delivery Points',
        description: 'Управление точками доставки',
      },
      {
        name: 'Vehicles',
        description: 'Управление транспортными средствами',
      },
      {
        name: 'Routes',
        description: 'Расчет маршрутов',
      },
      {
        name: 'Optimization',
        description: 'Оптимизация маршрутов',
      },
      {
        name: 'Health',
        description: 'Проверка работоспособности сервисов',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'API ключ для аутентификации',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'JWT токен для аутентификации',
        },
      },
      schemas: {
        DeliveryPoint: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Уникальный идентификатор точки доставки',
            },
            name: {
              type: 'string',
              description: 'Название точки доставки',
            },
            address: {
              type: 'string',
              description: 'Адрес точки доставки',
            },
            latitude: {
              type: 'number',
              format: 'float',
              description: 'Широта',
            },
            longitude: {
              type: 'number',
              format: 'float',
              description: 'Долгота',
            },
            timeWindowStart: {
              type: 'string',
              format: 'time',
              description: 'Начало временного окна (HH:mm)',
            },
            timeWindowEnd: {
              type: 'string',
              format: 'time',
              description: 'Конец временного окна (HH:mm)',
            },
            cargoWeight: {
              type: 'number',
              description: 'Вес груза в кг',
            },
            cargoVolume: {
              type: 'number',
              description: 'Объем груза в м³',
            },
            priority: {
              type: 'integer',
              description: 'Приоритет доставки (1-5)',
            },
          },
        },
        Vehicle: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Уникальный идентификатор транспортного средства',
            },
            name: {
              type: 'string',
              description: 'Название транспортного средства',
            },
            capacityWeight: {
              type: 'number',
              description: 'Грузоподъемность в кг',
            },
            capacityVolume: {
              type: 'number',
              description: 'Объем кузова в м³',
            },
            maxDistance: {
              type: 'number',
              description: 'Максимальная дальность поездки в км',
            },
            costPerKm: {
              type: 'number',
              description: 'Стоимость за километр',
            },
          },
        },
        Route: {
          type: 'object',
          properties: {
            distance: {
              type: 'number',
              description: 'Расстояние в метрах',
            },
            duration: {
              type: 'number',
              description: 'Время в секундах',
            },
            geometry: {
              type: 'array',
              items: {
                type: 'array',
                items: {
                  type: 'number',
                },
              },
              description: 'Координаты маршрута',
            },
          },
        },
        OptimizationRequest: {
          type: 'object',
          required: ['points', 'vehicles'],
          properties: {
            points: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/DeliveryPoint',
              },
              description: 'Список точек доставки',
            },
            vehicles: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/Vehicle',
              },
              description: 'Список транспортных средств',
            },
            settings: {
              type: 'object',
              properties: {
                algorithm: {
                  type: 'string',
                  enum: ['clarke-wright', 'lns', 'tabu'],
                  description: 'Алгоритм оптимизации',
                },
                maxIterations: {
                  type: 'integer',
                  description: 'Максимальное количество итераций',
                },
                timeLimit: {
                  type: 'integer',
                  description: 'Лимит времени в секундах',
                },
              },
            },
          },
        },
        OptimizationResult: {
          type: 'object',
          properties: {
            requestId: {
              type: 'string',
              description: 'ID запроса',
            },
            status: {
              type: 'string',
              enum: ['pending', 'processing', 'completed', 'error'],
              description: 'Статус оптимизации',
            },
            routes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  vehicleId: {
                    type: 'string',
                  },
                  points: {
                    type: 'array',
                    items: {
                      type: 'string',
                    },
                  },
                  distance: {
                    type: 'number',
                  },
                  duration: {
                    type: 'number',
                  },
                },
              },
            },
            totalDistance: {
              type: 'number',
              description: 'Общее расстояние в метрах',
            },
            totalDuration: {
              type: 'number',
              description: 'Общее время в секундах',
            },
          },
        },
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'string',
              description: 'Тип ошибки',
            },
            message: {
              type: 'string',
              description: 'Сообщение об ошибке',
            },
            statusCode: {
              type: 'integer',
              description: 'HTTP статус код',
            },
          },
        },
      },
    },
  },
  apis: ['./src/routes/*.ts', './src/index.ts'],
};

export const swaggerSpec = swaggerJsdoc(options);

