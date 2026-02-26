import { Vehicle, VehicleDb, CreateVehicleDto, UpdateVehicleDto } from '../types/vehicles.types';
import {
  getCachedVehicles,
  setCachedVehicles,
  getCachedVehicle,
  setCachedVehicle,
  deleteCachedVehicle,
  invalidateVehiclesCache,
} from '../cache/redis.cache';
import { logger } from '../utils/logger';
import { createSupabaseRestClient } from '../../../../shared/supabase-rest';

let supabaseRestClient: ReturnType<typeof createSupabaseRestClient> | null = null;

/**
 * Инициализация Supabase REST клиента
 */
function getSupabaseClient() {
  if (supabaseRestClient) return supabaseRestClient;

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('SUPABASE_URL and SUPABASE_KEY must be set');
  }

  supabaseRestClient = createSupabaseRestClient();
  return supabaseRestClient;
}

/**
 * Конвертация из формата БД в формат приложения
 */
function dbToVehicle(row: VehicleDb): Vehicle {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    capacity: row.capacity,
    volume: row.volume,
    fuelConsumption: row.fuel_consumption,
    costPerHour: row.cost_per_hour,
    driver: row.driver || undefined,
    isActive: row.is_active,
  };
}

/**
 * Конвертация из формата приложения в формат БД
 */
function vehicleToDb(vehicle: CreateVehicleDto | UpdateVehicleDto): any {
  const result: any = {};

  if ('name' in vehicle) result.name = vehicle.name;
  if ('type' in vehicle) result.type = vehicle.type;
  if ('capacity' in vehicle) result.capacity = vehicle.capacity;
  if ('volume' in vehicle) result.volume = vehicle.volume;
  if ('fuelConsumption' in vehicle) result.fuel_consumption = vehicle.fuelConsumption;
  if ('costPerHour' in vehicle) result.cost_per_hour = vehicle.costPerHour;
  if ('driver' in vehicle) result.driver = vehicle.driver || null;
  if ('isActive' in vehicle) result.is_active = vehicle.isActive;

  return result;
}

/**
 * Получить все транспортные средства
 */
export async function getVehicles(): Promise<Vehicle[]> {
  try {
    // Проверка кэша
    const cached = await getCachedVehicles();
    if (cached) {
      logger.info('Using cached vehicles');
      return cached;
    }

    const supabase = getSupabaseClient();
    const data = await supabase.get<VehicleDb>('vehicles', {
      select: '*',
      order: 'created_at.desc',
    });

    const vehicles = (data || []).map(dbToVehicle);

    // Сохранение в кэш
    await setCachedVehicles(vehicles);

    return vehicles;
  } catch (error: any) {
    // Обработка сетевых ошибок (DNS, таймауты) - возвращаем пустой массив
    if (error?.message?.includes('ENOTFOUND') || 
        error?.message?.includes('fetch failed') ||
        error?.message?.includes('ECONNREFUSED') ||
        error?.message?.includes('timeout')) {
      logger.warn('Supabase недоступен, возвращаем пустой список транспортных средств');
      return [];
    }
    logger.error('Error fetching vehicles:', error);
    throw error;
  }
}

/**
 * Получить транспортное средство по ID
 */
export async function getVehicleById(id: string): Promise<Vehicle | null> {
  try {
    // Проверка кэша
    const cached = await getCachedVehicle(id);
    if (cached) {
      return cached;
    }

    const supabase = getSupabaseClient();
    const data = await supabase.getById<VehicleDb>('vehicles', id);

    if (!data) return null;

    const vehicle = dbToVehicle(data);

    // Сохранение в кэш
    await setCachedVehicle(vehicle);

    return vehicle;
  } catch (error: any) {
    logger.error(`Error fetching vehicle ${id}:`, error);
    throw error;
  }
}

/**
 * Создать транспортное средство
 */
export async function createVehicle(vehicle: CreateVehicleDto): Promise<Vehicle> {
  try {
    const supabase = getSupabaseClient();
    const dbData = vehicleToDb(vehicle);
    dbData.created_at = new Date().toISOString();
    dbData.updated_at = new Date().toISOString();

    const data = await supabase.create<VehicleDb>('vehicles', dbData);

    const createdVehicle = dbToVehicle(data);

    // Инвалидация кэша
    await invalidateVehiclesCache();
    await setCachedVehicle(createdVehicle);

    return createdVehicle;
  } catch (error: any) {
    logger.error('Error creating vehicle:', error);
    throw error;
  }
}

/**
 * Обновить транспортное средство
 */
export async function updateVehicle(id: string, updates: UpdateVehicleDto): Promise<Vehicle> {
  try {
    const supabase = getSupabaseClient();
    const dbData = vehicleToDb(updates);
    dbData.updated_at = new Date().toISOString();

    const data = await supabase.update<VehicleDb>('vehicles', id, dbData);

    const updatedVehicle = dbToVehicle(data);

    // Инвалидация кэша
    await invalidateVehiclesCache();
    await setCachedVehicle(updatedVehicle);

    return updatedVehicle;
  } catch (error: any) {
    logger.error(`Error updating vehicle ${id}:`, error);
    throw error;
  }
}

/**
 * Удалить транспортное средство
 */
export async function deleteVehicle(id: string): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    await supabase.delete('vehicles', id);

    // Инвалидация кэша
    await deleteCachedVehicle(id);
  } catch (error: any) {
    logger.error(`Error deleting vehicle ${id}:`, error);
    throw error;
  }
}

/**
 * Массовое создание транспортных средств
 */
export async function createVehiclesBatch(vehicles: CreateVehicleDto[]): Promise<Vehicle[]> {
  try {
    const supabase = getSupabaseClient();
    const now = new Date().toISOString();

    // Создаем по одной, так как REST API может не поддерживать массовую вставку
    const createdVehicles: Vehicle[] = [];
    for (const vehicle of vehicles) {
      const dbData = vehicleToDb(vehicle);
      dbData.created_at = now;
      dbData.updated_at = now;
      const data = await supabase.create<VehicleDb>('vehicles', dbData);
      createdVehicles.push(dbToVehicle(data));
    }

    // Инвалидация кэша
    await invalidateVehiclesCache();

    return createdVehicles;
  } catch (error: any) {
    logger.error('Error creating vehicles batch:', error);
    throw error;
  }
}

/**
 * Удалить несколько транспортных средств
 */
export async function deleteVehicles(ids: string[]): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    // Удаляем по одной, так как REST API может не поддерживать массовое удаление
    for (const id of ids) {
      await supabase.delete('vehicles', id);
    }

    // Инвалидация кэша
    await invalidateVehiclesCache();
    for (const id of ids) {
      await deleteCachedVehicle(id);
    }
  } catch (error: any) {
    logger.error('Error deleting vehicles:', error);
    throw error;
  }
}

