/**
 * Unit тесты для Route Optimization Service
 */

import { DeliveryPoint, Vehicle, OptimizationSettings } from '../../services/route-optimization/src/types/optimization.types';
import { clarkeWrightSavings } from '../../services/route-optimization/src/services/clarke-wright.service';
import { calculateSolutionCost } from '../../services/route-optimization/src/services/cost-calculator.service';
import { getDistance, getTravelTime, timeToMinutes } from '../../services/route-optimization/src/utils/helpers';

describe('Route Optimization Service - Unit Tests', () => {
  const mockDepot: DeliveryPoint = {
    id: 'depot-1',
    type: 'depot',
    address: 'База',
    coordinates: [55.7558, 37.6173],
    timeWindow: { start: '07:00', end: '20:00' },
    cargo: { weight: 0, volume: 0 },
    priority: 'low',
  };

  const mockPoints: DeliveryPoint[] = [
    mockDepot,
    {
      id: 'point-1',
      type: 'delivery',
      address: 'Точка 1',
      coordinates: [55.7512, 37.6184],
      timeWindow: { start: '09:00', end: '12:00' },
      cargo: { weight: 100, volume: 1 },
      priority: 'high',
    },
    {
      id: 'point-2',
      type: 'delivery',
      address: 'Точка 2',
      coordinates: [55.7600, 37.6200],
      timeWindow: { start: '10:00', end: '14:00' },
      cargo: { weight: 200, volume: 2 },
      priority: 'medium',
    },
  ];

  const mockVehicles: Vehicle[] = [
    {
      id: 'vehicle-1',
      name: 'Грузовик 1',
      type: 'truck',
      capacity: 1000,
      volume: 10,
      fuelConsumption: 20,
      costPerHour: 500,
      isActive: true,
    },
  ];

  const mockSettings: OptimizationSettings = {
    strategy: 'FAST',
    minimizeDistance: true,
    minimizeTime: false,
    considerTraffic: false,
    strictTimeWindows: true,
    balanceLoad: true,
    considerWeightVolume: true,
    allowBreaks: false,
    maxRouteLength: 200,
    maxDriverTime: 8,
    maxIdleTime: 30,
    loadingTime: 15,
    timeBuffer: 10,
  };

  describe('Helpers', () => {
    it('должен конвертировать время в минуты', () => {
      expect(timeToMinutes('07:00')).toBe(420);
      expect(timeToMinutes('12:30')).toBe(750);
      expect(timeToMinutes('23:59')).toBe(1439);
    });

    it('должен вычислять расстояние между точками', () => {
      const distance = getDistance(mockDepot, mockPoints[1], {
        distances: new Map(),
        travelTimes: new Map(),
      });
      expect(distance).toBeGreaterThan(0);
      expect(typeof distance).toBe('number');
    });

    it('должен вычислять время движения', () => {
      const time = getTravelTime(mockDepot, mockPoints[1], 420, {
        distances: new Map(),
        travelTimes: new Map(),
      });
      expect(time).toBeGreaterThan(0);
      expect(typeof time).toBe('number');
    });
  });

  describe('Clarke-Wright Algorithm', () => {
    it('должен создавать начальное решение', () => {
      const routes = clarkeWrightSavings(mockPoints, mockVehicles, mockSettings, {
        distances: new Map(),
        travelTimes: new Map(),
      });

      expect(Array.isArray(routes)).toBe(true);
      expect(routes.length).toBeGreaterThan(0);
    });

    it('должен включать depot в каждый маршрут', () => {
      const routes = clarkeWrightSavings(mockPoints, mockVehicles, mockSettings, {
        distances: new Map(),
        travelTimes: new Map(),
      });

      routes.forEach(route => {
        expect(route.points).toContain(mockDepot.id);
      });
    });
  });

  describe('Cost Calculator', () => {
    it('должен вычислять стоимость решения', () => {
      const routes = clarkeWrightSavings(mockPoints, mockVehicles, mockSettings, {
        distances: new Map(),
        travelTimes: new Map(),
      });

      const cost = calculateSolutionCost(
        routes,
        mockSettings,
        mockPoints,
        mockVehicles,
        false,
        false,
        {
          distances: new Map(),
          travelTimes: new Map(),
        },
        mockDepot
      );

      expect(typeof cost).toBe('number');
      expect(cost).toBeGreaterThanOrEqual(0);
    });
  });
});

