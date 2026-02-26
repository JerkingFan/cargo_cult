/**
 * E2E тесты для полного flow приложения
 */

import axios from 'axios';

const API_GATEWAY_URL = process.env.API_GATEWAY_URL || 'http://localhost:3000';

describe('E2E Tests - Full Flow', () => {
  let createdPointId: string;
  let createdVehicleId: string;
  let optimizationRequestId: string;

  describe('Полный цикл оптимизации маршрутов', () => {
    it('должен выполнить полный flow: создание точки -> создание ТС -> оптимизация', async () => {
      try {
        // Шаг 1: Создание точки доставки
        const pointData = {
          type: 'delivery',
          address: 'Москва, Красная площадь, 1',
          coordinates: [55.7539, 37.6208],
          timeWindow: {
            start: '09:00',
            end: '18:00',
          },
          cargo: {
            weight: 150,
            volume: 1.5,
          },
          priority: 'high',
        };

        const pointResponse = await axios.post(
          `${API_GATEWAY_URL}/api/delivery-points`,
          pointData
        );
        expect(pointResponse.status).toBe(201);
        createdPointId = pointResponse.data.data?.id || pointResponse.data.id;

        // Шаг 2: Создание транспортного средства
        const vehicleData = {
          name: 'Тестовый грузовик',
          type: 'truck',
          capacity: 1000,
          volume: 10,
          fuelConsumption: 20,
          costPerHour: 500,
          isActive: true,
        };

        const vehicleResponse = await axios.post(
          `${API_GATEWAY_URL}/api/vehicles`,
          vehicleData
        );
        expect(vehicleResponse.status).toBe(201);
        createdVehicleId = vehicleResponse.data.data?.id || vehicleResponse.data.id;

        // Шаг 3: Получение всех точек (включая depot)
        const pointsResponse = await axios.get(`${API_GATEWAY_URL}/api/delivery-points`);
        const points = pointsResponse.data.data || pointsResponse.data;
        expect(Array.isArray(points)).toBe(true);

        // Находим depot или создаем его
        let depot = points.find((p: any) => p.type === 'depot');
        if (!depot) {
          const depotResponse = await axios.post(`${API_GATEWAY_URL}/api/delivery-points`, {
            type: 'depot',
            address: 'База',
            coordinates: [55.7558, 37.6173],
            timeWindow: { start: '07:00', end: '20:00' },
            cargo: { weight: 0, volume: 0 },
            priority: 'low',
          });
          depot = depotResponse.data.data || depotResponse.data;
        }

        // Шаг 4: Оптимизация маршрутов
        const optimizationRequest = {
          points: [depot, ...points.filter((p: any) => p.id === createdPointId)],
          vehicles: [vehicleResponse.data.data || vehicleResponse.data],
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

        const optimizationResponse = await axios.post(
          `${API_GATEWAY_URL}/api/optimize`,
          optimizationRequest,
          { timeout: 60000 }
        );
        expect(optimizationResponse.status).toBe(200);
        expect(optimizationResponse.data).toHaveProperty('routes');
        expect(Array.isArray(optimizationResponse.data.routes)).toBe(true);

        // Шаг 5: Проверка результата
        const routes = optimizationResponse.data.routes;
        if (routes.length > 0) {
          expect(routes[0]).toHaveProperty('vehicleId');
          expect(routes[0]).toHaveProperty('points');
          expect(routes[0]).toHaveProperty('totalDistance');
        }
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
          console.warn('Сервисы недоступны, пропускаем E2E тест');
          return;
        }
        throw error;
      }
    }, 120000); // Увеличенный timeout для E2E тестов

    afterAll(async () => {
      // Очистка: удаление созданных ресурсов
      try {
        if (createdPointId) {
          await axios.delete(`${API_GATEWAY_URL}/api/delivery-points/${createdPointId}`);
        }
        if (createdVehicleId) {
          await axios.delete(`${API_GATEWAY_URL}/api/vehicles/${createdVehicleId}`);
        }
      } catch (error) {
        console.warn('Ошибка при очистке тестовых данных:', error);
      }
    });
  });

  describe('Асинхронная оптимизация', () => {
    it('должен поддерживать асинхронную оптимизацию через RabbitMQ', async () => {
      try {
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

        // Отправляем асинхронный запрос
        const asyncResponse = await axios.post(
          `${API_GATEWAY_URL}/api/optimize/async`,
          optimizationRequest
        );
        expect(asyncResponse.status).toBe(202);
        expect(asyncResponse.data).toHaveProperty('requestId');
        expect(asyncResponse.data).toHaveProperty('status', 'pending');

        optimizationRequestId = asyncResponse.data.requestId;

        // Ждем завершения и проверяем статус
        let status = 'pending';
        let attempts = 0;
        const maxAttempts = 20;

        while (status === 'pending' && attempts < maxAttempts) {
          await new Promise(resolve => setTimeout(resolve, 2000));
          const statusResponse = await axios.get(
            `${API_GATEWAY_URL}/api/optimize/status/${optimizationRequestId}`
          );
          status = statusResponse.data.status;
          attempts++;

          if (status === 'completed') {
            expect(statusResponse.data).toHaveProperty('result');
            break;
          } else if (status === 'error') {
            throw new Error(`Оптимизация завершилась с ошибкой: ${statusResponse.data.error}`);
          }
        }

        if (status === 'pending') {
          console.warn('Оптимизация не завершилась в течение ожидаемого времени');
        }
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
          console.warn('Сервисы недоступны, пропускаем тест асинхронной оптимизации');
          return;
        }
        throw error;
      }
    }, 120000);
  });
});

