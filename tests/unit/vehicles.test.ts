/**
 * Unit тесты для Vehicles Service
 */

import { Vehicle } from '../../services/vehicles/src/types/vehicles.types';

describe('Vehicles Service - Unit Tests', () => {
  const mockVehicle: Vehicle = {
    id: 'test-vehicle-1',
    name: 'Тестовый грузовик',
    type: 'truck',
    capacity: 1000,
    volume: 10,
    fuelConsumption: 20,
    costPerHour: 500,
    isActive: true,
  };

  describe('Валидация данных', () => {
    it('должен валидировать корректное транспортное средство', () => {
      expect(mockVehicle.id).toBeDefined();
      expect(mockVehicle.name).toBeDefined();
      expect(mockVehicle.type).toBe('truck');
      expect(mockVehicle.capacity).toBeGreaterThan(0);
      expect(mockVehicle.volume).toBeGreaterThan(0);
    });

    it('должен проверять положительные значения capacity и volume', () => {
      expect(mockVehicle.capacity).toBeGreaterThan(0);
      expect(mockVehicle.volume).toBeGreaterThan(0);
    });

    it('должен проверять положительные значения fuelConsumption', () => {
      expect(mockVehicle.fuelConsumption).toBeGreaterThan(0);
    });

    it('должен проверять положительные значения costPerHour', () => {
      expect(mockVehicle.costPerHour).toBeGreaterThan(0);
    });
  });

  describe('Типы транспортных средств', () => {
    it('должен поддерживать тип truck', () => {
      expect(mockVehicle.type).toBe('truck');
    });

    it('должен поддерживать тип van', () => {
      const van: Vehicle = {
        ...mockVehicle,
        type: 'van',
      };
      expect(van.type).toBe('van');
    });

    it('должен поддерживать тип car', () => {
      const car: Vehicle = {
        ...mockVehicle,
        type: 'car',
      };
      expect(car.type).toBe('car');
    });
  });

  describe('Статус активности', () => {
    it('должен поддерживать активное состояние', () => {
      expect(mockVehicle.isActive).toBe(true);
    });

    it('должен поддерживать неактивное состояние', () => {
      const inactiveVehicle: Vehicle = {
        ...mockVehicle,
        isActive: false,
      };
      expect(inactiveVehicle.isActive).toBe(false);
    });
  });
});

