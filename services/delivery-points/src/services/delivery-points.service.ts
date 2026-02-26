import { DeliveryPoint, DeliveryPointDb, CreateDeliveryPointDto, UpdateDeliveryPointDto } from '../types/delivery-points.types';
import { getCachedPoints, setCachedPoints, getCachedPoint, setCachedPoint, deleteCachedPoint, invalidatePointsCache } from '../cache/redis.cache';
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
function dbToDeliveryPoint(row: DeliveryPointDb): DeliveryPoint {
  return {
    id: row.id,
    type: row.type,
    address: row.address,
    coordinates: row.coordinates,
    timeWindow: {
      start: row.time_window_start,
      end: row.time_window_end,
    },
    cargo: {
      weight: row.cargo_weight,
      volume: row.cargo_volume,
      type: row.cargo_type || undefined,
    },
    priority: row.priority,
    notes: row.notes || undefined,
  };
}

/**
 * Конвертация из формата приложения в формат БД
 */
function deliveryPointToDb(point: CreateDeliveryPointDto | UpdateDeliveryPointDto): any {
  const result: any = {};

  if ('type' in point) result.type = point.type;
  if ('address' in point) result.address = point.address;
  if ('coordinates' in point) result.coordinates = point.coordinates;
  
  if ('timeWindow' in point && point.timeWindow) {
    result.time_window_start = point.timeWindow.start;
    result.time_window_end = point.timeWindow.end;
  }
  
  if ('cargo' in point && point.cargo) {
    if ('weight' in point.cargo) result.cargo_weight = point.cargo.weight;
    if ('volume' in point.cargo) result.cargo_volume = point.cargo.volume;
    if ('type' in point.cargo) result.cargo_type = point.cargo.type || null;
  }
  
  if ('priority' in point) result.priority = point.priority;
  if ('notes' in point) result.notes = point.notes || null;

  return result;
}

/**
 * Получить все точки доставки
 */
export async function getDeliveryPoints(): Promise<DeliveryPoint[]> {
  try {
    // Проверка кэша
    const cached = await getCachedPoints();
    if (cached) {
      logger.info('Using cached delivery points');
      return cached;
    }

    const supabase = getSupabaseClient();
    const data = await supabase.get<DeliveryPointDb>('delivery_points', {
      select: '*',
      order: 'created_at.desc',
    });

    const points = (data || []).map(dbToDeliveryPoint);
    
    // Сохранение в кэш
    await setCachedPoints(points);
    
    return points;
  } catch (error: any) {
    // Обработка сетевых ошибок (DNS, таймауты) - возвращаем пустой массив
    if (error?.message?.includes('ENOTFOUND') || 
        error?.message?.includes('fetch failed') ||
        error?.message?.includes('ECONNREFUSED') ||
        error?.message?.includes('timeout') ||
        error?.message?.includes('Не удалось подключиться')) {
      logger.warn('Supabase недоступен (проблема с сетью/DNS), возвращаем пустой список точек доставки');
      logger.warn('Детали ошибки:', error.message);
      return [];
    }
    logger.error('Error fetching delivery points:', error);
    throw error;
  }
}

/**
 * Получить точку доставки по ID
 */
export async function getDeliveryPointById(id: string): Promise<DeliveryPoint | null> {
  try {
    // Проверка кэша
    const cached = await getCachedPoint(id);
    if (cached) {
      return cached;
    }

    const supabase = getSupabaseClient();
    const data = await supabase.getById<DeliveryPointDb>('delivery_points', id);

    if (!data) return null;

    const point = dbToDeliveryPoint(data);
    
    // Сохранение в кэш
    await setCachedPoint(point);
    
    return point;
  } catch (error: any) {
    logger.error(`Error fetching delivery point ${id}:`, error);
    throw error;
  }
}

/**
 * Создать точку доставки
 */
export async function createDeliveryPoint(point: CreateDeliveryPointDto): Promise<DeliveryPoint> {
  try {
    const supabase = getSupabaseClient();
    const dbData = deliveryPointToDb(point);
    dbData.created_at = new Date().toISOString();
    dbData.updated_at = new Date().toISOString();

    logger.info('Creating delivery point in Supabase:', { dbData });
    const data = await supabase.create<DeliveryPointDb>('delivery_points', dbData);
    logger.info('Delivery point created successfully:', { data });

    const createdPoint = dbToDeliveryPoint(data);
    
    // Инвалидация кэша
    await invalidatePointsCache();
    await setCachedPoint(createdPoint);
    
    return createdPoint;
  } catch (error: any) {
    // Обработка сетевых ошибок (DNS, таймауты) - выбрасываем понятную ошибку
    if (error?.message?.includes('ENOTFOUND') || 
        error?.message?.includes('fetch failed') ||
        error?.message?.includes('ECONNREFUSED') ||
        error?.message?.includes('timeout') ||
        error?.message?.includes('Request timeout') ||
        error?.message?.includes('Не удалось подключиться')) {
      logger.error('Supabase недоступен при создании точки доставки:', error.message);
      logger.error('Возможные причины: проблемы с DNS, нет подключения к интернету, или Supabase недоступен');
      throw new Error('База данных Supabase недоступна. Проверьте подключение к интернету и настройки DNS.');
    }
    logger.error('Error creating delivery point:', error);
    logger.error('Error details:', { message: error.message, stack: error.stack });
    throw error;
  }
}

/**
 * Обновить точку доставки
 */
export async function updateDeliveryPoint(
  id: string,
  updates: UpdateDeliveryPointDto
): Promise<DeliveryPoint> {
  try {
    const supabase = getSupabaseClient();
    const dbData = deliveryPointToDb(updates);
    dbData.updated_at = new Date().toISOString();

    const data = await supabase.update<DeliveryPointDb>('delivery_points', id, dbData);

    const updatedPoint = dbToDeliveryPoint(data);
    
    // Инвалидация кэша
    await invalidatePointsCache();
    await setCachedPoint(updatedPoint);
    
    return updatedPoint;
  } catch (error: any) {
    logger.error(`Error updating delivery point ${id}:`, error);
    throw error;
  }
}

/**
 * Удалить точку доставки
 */
export async function deleteDeliveryPoint(id: string): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    await supabase.delete('delivery_points', id);

    // Инвалидация кэша
    await deleteCachedPoint(id);
  } catch (error: any) {
    logger.error(`Error deleting delivery point ${id}:`, error);
    throw error;
  }
}

/**
 * Массовое создание точек доставки
 */
export async function createDeliveryPointsBatch(
  points: CreateDeliveryPointDto[]
): Promise<DeliveryPoint[]> {
  try {
    const supabase = getSupabaseClient();
    const now = new Date().toISOString();
    
    // Создаем по одной, так как REST API может не поддерживать массовую вставку
    const createdPoints: DeliveryPoint[] = [];
    for (const point of points) {
      const dbData = deliveryPointToDb(point);
      dbData.created_at = now;
      dbData.updated_at = now;
      const data = await supabase.create<DeliveryPointDb>('delivery_points', dbData);
      createdPoints.push(dbToDeliveryPoint(data));
    }
    
    // Инвалидация кэша
    await invalidatePointsCache();
    
    return createdPoints;
  } catch (error: any) {
    logger.error('Error creating delivery points batch:', error);
    throw error;
  }
}

/**
 * Удалить несколько точек доставки
 */
export async function deleteDeliveryPoints(ids: string[]): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    // Удаляем по одной, так как REST API может не поддерживать массовое удаление
    for (const id of ids) {
      await supabase.delete('delivery_points', id);
    }

    // Инвалидация кэша
    await invalidatePointsCache();
    for (const id of ids) {
      await deleteCachedPoint(id);
    }
  } catch (error: any) {
    logger.error('Error deleting delivery points:', error);
    throw error;
  }
}

