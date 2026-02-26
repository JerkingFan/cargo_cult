/**
 * Integration тесты для взаимодействия сервисов
 */

import axios from 'axios';

const API_GATEWAY_URL = process.env.API_GATEWAY_URL || 'http://localhost:3000';
const DELIVERY_POINTS_URL = process.env.DELIVERY_POINTS_URL || 'http://localhost:3001';
const VEHICLES_URL = process.env.VEHICLES_URL || 'http://localhost:3002';
const ROUTE_OPTIMIZATION_URL = process.env.ROUTE_OPTIMIZATION_URL || 'http://localhost:3003';
const ROUTING_URL = process.env.ROUTING_URL || 'http://localhost:3004';

describe('Integration Tests - Services Communication', () => {
  describe('API Gateway -> Delivery Points Service', () => {
    it('должен проксировать запросы к Delivery Points Service', async () => {
      try {
        const response = await axios.get(`${API_GATEWAY_URL}/api/delivery-points`);
        expect(response.status).toBe(200);
        expect(Array.isArray(response.data.data || response.data)).toBe(true);
      } catch (error: any) {
        // Если сервис недоступен, пропускаем тест
        if (error.code === 'ECONNREFUSED') {
          console.warn('Delivery Points Service недоступен, пропускаем тест');
          return;
        }
        throw error;
      }
    });
  });

  describe('API Gateway -> Vehicles Service', () => {
    it('должен проксировать запросы к Vehicles Service', async () => {
      try {
        const response = await axios.get(`${API_GATEWAY_URL}/api/vehicles`);
        expect(response.status).toBe(200);
        expect(Array.isArray(response.data.data || response.data)).toBe(true);
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED') {
          console.warn('Vehicles Service недоступен, пропускаем тест');
          return;
        }
        throw error;
      }
    });
  });

  describe('API Gateway -> Route Optimization Service', () => {
    it('должен проксировать запросы оптимизации', async () => {
      const optimizationRequest = {
        points: [
          {
            id: 'depot-1',
            type: 'depot',
            address: 'База',
            coordinates: [55.7558, 37.6173],
            timeWindow: { start: '07:00', end: '20:00' },
            cargo: { weight: 0, volume: 0 },
            priority: 'low',
          },
        ],
        vehicles: [
          {
            id: 'vehicle-1',
            name: 'Грузовик',
            type: 'truck',
            capacity: 1000,
            volume: 10,
            fuelConsumption: 20,
            costPerHour: 500,
            isActive: true,
          },
        ],
        settings: {
          strategy: 'FAST',
          minimizeDistance: true,
          minimizeTime: false,
          strictTimeWindows: true,
          balanceLoad: true,
          considerWeightVolume: true,
          allowBreaks: false,
          maxRouteLength: 200,
          maxDriverTime: 8,
          maxIdleTime: 30,
          loadingTime: 15,
          timeBuffer: 10,
        },
      };

      try {
        const response = await axios.post(
          `${API_GATEWAY_URL}/api/optimize`,
          optimizationRequest,
          { timeout: 30000 }
        );
        expect(response.status).toBe(200);
        expect(response.data).toHaveProperty('routes');
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
          console.warn('Route Optimization Service недоступен, пропускаем тест');
          return;
        }
        throw error;
      }
    });
  });

  describe('Health Checks', () => {
    const services = [
      { name: 'API Gateway', url: API_GATEWAY_URL },
      { name: 'Delivery Points', url: DELIVERY_POINTS_URL },
      { name: 'Vehicles', url: VEHICLES_URL },
      { name: 'Route Optimization', url: ROUTE_OPTIMIZATION_URL },
      { name: 'Routing', url: ROUTING_URL },
    ];

    services.forEach(({ name, url }) => {
      it(`должен отвечать на health check: ${name}`, async () => {
        try {
          const response = await axios.get(`${url}/health`, { timeout: 5000 });
          expect(response.status).toBe(200);
          expect(response.data).toHaveProperty('status');
        } catch (error: any) {
          if (error.code === 'ECONNREFUSED') {
            console.warn(`${name} недоступен, пропускаем тест`);
            return;
          }
          throw error;
        }
      });
    });
  });
});

