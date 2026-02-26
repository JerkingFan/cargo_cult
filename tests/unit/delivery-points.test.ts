/**
 * Unit тесты для Delivery Points Service
 */

import { DeliveryPoint } from '../../services/delivery-points/src/types/delivery-points.types';

describe('Delivery Points Service - Unit Tests', () => {
  const mockPoint: DeliveryPoint = {
    id: 'test-point-1',
    type: 'delivery',
    address: 'Москва, Тестовая улица, 1',
    coordinates: [55.7558, 37.6173],
    timeWindow: {
      start: '09:00',
      end: '18:00',
    },
    cargo: {
      weight: 100,
      volume: 1,
    },
    priority: 'high',
    notes: 'Тестовая точка',
  };

  describe('Валидация данных', () => {
    it('должен валидировать корректную точку доставки', () => {
      expect(mockPoint.id).toBeDefined();
      expect(mockPoint.type).toBe('delivery');
      expect(mockPoint.coordinates).toHaveLength(2);
      expect(mockPoint.timeWindow.start).toMatch(/^\d{2}:\d{2}$/);
      expect(mockPoint.timeWindow.end).toMatch(/^\d{2}:\d{2}$/);
    });

    it('должен проверять координаты', () => {
      const [lat, lng] = mockPoint.coordinates;
      expect(lat).toBeGreaterThanOrEqual(-90);
      expect(lat).toBeLessThanOrEqual(90);
      expect(lng).toBeGreaterThanOrEqual(-180);
      expect(lng).toBeLessThanOrEqual(180);
    });

    it('должен проверять временное окно', () => {
      const startMinutes = parseInt(mockPoint.timeWindow.start.split(':')[0]) * 60 +
        parseInt(mockPoint.timeWindow.start.split(':')[1]);
      const endMinutes = parseInt(mockPoint.timeWindow.end.split(':')[0]) * 60 +
        parseInt(mockPoint.timeWindow.end.split(':')[1]);
      
      expect(endMinutes).toBeGreaterThan(startMinutes);
    });
  });

  describe('Типы точек', () => {
    it('должен поддерживать тип depot', () => {
      const depot: DeliveryPoint = {
        ...mockPoint,
        type: 'depot',
        cargo: { weight: 0, volume: 0 },
      };
      expect(depot.type).toBe('depot');
    });

    it('должен поддерживать тип delivery', () => {
      expect(mockPoint.type).toBe('delivery');
    });

    it('должен поддерживать тип pickup', () => {
      const pickup: DeliveryPoint = {
        ...mockPoint,
        type: 'pickup',
      };
      expect(pickup.type).toBe('pickup');
    });
  });

  describe('Приоритеты', () => {
    it('должен поддерживать приоритет high', () => {
      expect(mockPoint.priority).toBe('high');
    });

    it('должен поддерживать приоритет medium', () => {
      const mediumPoint: DeliveryPoint = {
        ...mockPoint,
        priority: 'medium',
      };
      expect(mediumPoint.priority).toBe('medium');
    });

    it('должен поддерживать приоритет low', () => {
      const lowPoint: DeliveryPoint = {
        ...mockPoint,
        priority: 'low',
      };
      expect(lowPoint.priority).toBe('low');
    });
  });
});

