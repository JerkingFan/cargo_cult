import { CreateVehicleDto, UpdateVehicleDto, VehicleType } from '../types/vehicles.types';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Валидация типа транспортного средства
 */
function validateVehicleType(type: any): type is VehicleType {
  return ['car', 'van', 'truck'].includes(type);
}

/**
 * Валидация создания транспортного средства
 */
export function validateCreateVehicle(data: any): CreateVehicleDto {
  if (!data.name || typeof data.name !== 'string' || data.name.trim().length === 0) {
    throw new ValidationError('Invalid or missing name');
  }

  if (!data.type || !validateVehicleType(data.type)) {
    throw new ValidationError('Invalid or missing type. Must be: car, van, or truck');
  }

  if (typeof data.capacity !== 'number' || data.capacity <= 0) {
    throw new ValidationError('Invalid capacity. Must be a positive number');
  }

  if (typeof data.volume !== 'number' || data.volume <= 0) {
    throw new ValidationError('Invalid volume. Must be a positive number');
  }

  if (typeof data.fuelConsumption !== 'number' || data.fuelConsumption <= 0) {
    throw new ValidationError('Invalid fuelConsumption. Must be a positive number');
  }

  if (typeof data.costPerHour !== 'number' || data.costPerHour <= 0) {
    throw new ValidationError('Invalid costPerHour. Must be a positive number');
  }

  return {
    name: data.name.trim(),
    type: data.type,
    capacity: data.capacity,
    volume: data.volume,
    fuelConsumption: data.fuelConsumption,
    costPerHour: data.costPerHour,
    driver: data.driver,
    isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
  };
}

/**
 * Валидация обновления транспортного средства
 */
export function validateUpdateVehicle(data: any): UpdateVehicleDto {
  const update: UpdateVehicleDto = {};

  if (data.name !== undefined) {
    if (typeof data.name !== 'string' || data.name.trim().length === 0) {
      throw new ValidationError('Invalid name');
    }
    update.name = data.name.trim();
  }

  if (data.type !== undefined) {
    if (!validateVehicleType(data.type)) {
      throw new ValidationError('Invalid type. Must be: car, van, or truck');
    }
    update.type = data.type;
  }

  if (data.capacity !== undefined) {
    if (typeof data.capacity !== 'number' || data.capacity <= 0) {
      throw new ValidationError('Invalid capacity. Must be a positive number');
    }
    update.capacity = data.capacity;
  }

  if (data.volume !== undefined) {
    if (typeof data.volume !== 'number' || data.volume <= 0) {
      throw new ValidationError('Invalid volume. Must be a positive number');
    }
    update.volume = data.volume;
  }

  if (data.fuelConsumption !== undefined) {
    if (typeof data.fuelConsumption !== 'number' || data.fuelConsumption <= 0) {
      throw new ValidationError('Invalid fuelConsumption. Must be a positive number');
    }
    update.fuelConsumption = data.fuelConsumption;
  }

  if (data.costPerHour !== undefined) {
    if (typeof data.costPerHour !== 'number' || data.costPerHour <= 0) {
      throw new ValidationError('Invalid costPerHour. Must be a positive number');
    }
    update.costPerHour = data.costPerHour;
  }

  if (data.driver !== undefined) {
    update.driver = data.driver || undefined;
  }

  if (data.isActive !== undefined) {
    update.isActive = Boolean(data.isActive);
  }

  return update;
}

