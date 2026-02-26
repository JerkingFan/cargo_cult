import { CreateDeliveryPointDto, UpdateDeliveryPointDto, PointType, Priority } from '../types/delivery-points.types';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Валидация типа точки
 */
function validatePointType(type: any): type is PointType {
  return ['depot', 'pickup', 'delivery'].includes(type);
}

/**
 * Валидация приоритета
 */
function validatePriority(priority: any): priority is Priority {
  return ['low', 'medium', 'high'].includes(priority);
}

/**
 * Валидация координат
 */
function validateCoordinates(coords: any): coords is [number, number] {
  return (
    Array.isArray(coords) &&
    coords.length === 2 &&
    typeof coords[0] === 'number' &&
    typeof coords[1] === 'number' &&
    coords[0] >= -90 && coords[0] <= 90 && // широта
    coords[1] >= -180 && coords[1] <= 180 // долгота
  );
}

/**
 * Валидация времени в формате HH:mm
 */
function validateTime(time: string): boolean {
  const timeRegex = /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/;
  if (!timeRegex.test(time)) {
    return false;
  }
  return true;
}

/**
 * Валидация временного окна
 */
function validateTimeWindow(start: string, end: string): boolean {
  if (!validateTime(start) || !validateTime(end)) {
    return false;
  }
  
  const [startHours, startMinutes] = start.split(':').map(Number);
  const [endHours, endMinutes] = end.split(':').map(Number);
  
  const startTotal = startHours * 60 + startMinutes;
  const endTotal = endHours * 60 + endMinutes;
  
  return startTotal < endTotal;
}

/**
 * Валидация создания точки доставки
 */
export function validateCreateDeliveryPoint(data: any): CreateDeliveryPointDto {
  if (!data.type || !validatePointType(data.type)) {
    throw new ValidationError('Invalid or missing type. Must be: depot, pickup, or delivery');
  }

  if (!data.address || typeof data.address !== 'string' || data.address.trim().length === 0) {
    throw new ValidationError('Invalid or missing address');
  }

  if (!data.coordinates || !validateCoordinates(data.coordinates)) {
    throw new ValidationError('Invalid or missing coordinates. Must be [lat, lng] array');
  }

  if (!data.timeWindow || !data.timeWindow.start || !data.timeWindow.end) {
    throw new ValidationError('Invalid or missing timeWindow');
  }

  if (!validateTimeWindow(data.timeWindow.start, data.timeWindow.end)) {
    throw new ValidationError('Invalid timeWindow. Start must be before end, format: HH:mm');
  }

  if (!data.cargo) {
    throw new ValidationError('Missing cargo information');
  }

  if (typeof data.cargo.weight !== 'number' || data.cargo.weight < 0) {
    throw new ValidationError('Invalid cargo.weight. Must be a non-negative number');
  }

  if (typeof data.cargo.volume !== 'number' || data.cargo.volume < 0) {
    throw new ValidationError('Invalid cargo.volume. Must be a non-negative number');
  }

  if (!data.priority || !validatePriority(data.priority)) {
    throw new ValidationError('Invalid or missing priority. Must be: low, medium, or high');
  }

  return {
    type: data.type,
    address: data.address.trim(),
    coordinates: data.coordinates,
    timeWindow: {
      start: data.timeWindow.start,
      end: data.timeWindow.end,
    },
    cargo: {
      weight: data.cargo.weight,
      volume: data.cargo.volume,
      type: data.cargo.type,
    },
    priority: data.priority,
    notes: data.notes,
  };
}

/**
 * Валидация обновления точки доставки
 */
export function validateUpdateDeliveryPoint(data: any): UpdateDeliveryPointDto {
  const update: UpdateDeliveryPointDto = {};

  if (data.type !== undefined) {
    if (!validatePointType(data.type)) {
      throw new ValidationError('Invalid type. Must be: depot, pickup, or delivery');
    }
    update.type = data.type;
  }

  if (data.address !== undefined) {
    if (typeof data.address !== 'string' || data.address.trim().length === 0) {
      throw new ValidationError('Invalid address');
    }
    update.address = data.address.trim();
  }

  if (data.coordinates !== undefined) {
    if (!validateCoordinates(data.coordinates)) {
      throw new ValidationError('Invalid coordinates. Must be [lat, lng] array');
    }
    update.coordinates = data.coordinates;
  }

  if (data.timeWindow !== undefined) {
    if (!data.timeWindow.start || !data.timeWindow.end) {
      throw new ValidationError('Invalid timeWindow. Both start and end are required');
    }
    if (!validateTimeWindow(data.timeWindow.start, data.timeWindow.end)) {
      throw new ValidationError('Invalid timeWindow. Start must be before end, format: HH:mm');
    }
    update.timeWindow = {
      start: data.timeWindow.start,
      end: data.timeWindow.end,
    };
  }

  if (data.cargo !== undefined) {
    update.cargo = {};
    if (data.cargo.weight !== undefined) {
      if (typeof data.cargo.weight !== 'number' || data.cargo.weight < 0) {
        throw new ValidationError('Invalid cargo.weight. Must be a non-negative number');
      }
      update.cargo.weight = data.cargo.weight;
    }
    if (data.cargo.volume !== undefined) {
      if (typeof data.cargo.volume !== 'number' || data.cargo.volume < 0) {
        throw new ValidationError('Invalid cargo.volume. Must be a non-negative number');
      }
      update.cargo.volume = data.cargo.volume;
    }
    if (data.cargo.type !== undefined) {
      update.cargo.type = data.cargo.type;
    }
  }

  if (data.priority !== undefined) {
    if (!validatePriority(data.priority)) {
      throw new ValidationError('Invalid priority. Must be: low, medium, or high');
    }
    update.priority = data.priority;
  }

  if (data.notes !== undefined) {
    update.notes = data.notes;
  }

  return update;
}

