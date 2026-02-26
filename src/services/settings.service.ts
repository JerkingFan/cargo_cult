import { supabase } from '@/lib/supabase';
import { OptimizationSettings } from '@/types';

/**
 * Конвертация данных из БД в формат приложения
 */
function dbToSettings(row: any): OptimizationSettings {
  return {
    minimizeDistance: row.minimize_distance,
    minimizeTime: row.minimize_time,
    considerTraffic: row.consider_traffic,
    trafficMode: row.traffic_mode,
    strictTimeWindows: row.strict_time_windows,
    balanceLoad: row.balance_load,
    considerWeightVolume: row.consider_weight_volume,
    allowBreaks: row.allow_breaks,
    maxRouteLength: row.max_route_length,
    maxDriverTime: row.max_driver_time,
    maxIdleTime: row.max_idle_time,
    loadingTime: row.loading_time,
    timeBuffer: row.time_buffer,
  };
}

/**
 * Конвертация данных приложения в формат БД
 */
function settingsToDb(settings: OptimizationSettings): any {
  return {
    minimize_distance: settings.minimizeDistance,
    minimize_time: settings.minimizeTime,
    consider_traffic: settings.considerTraffic,
    traffic_mode: settings.trafficMode,
    strict_time_windows: settings.strictTimeWindows,
    balance_load: settings.balanceLoad,
    consider_weight_volume: settings.considerWeightVolume,
    allow_breaks: settings.allowBreaks,
    max_route_length: settings.maxRouteLength,
    max_driver_time: settings.maxDriverTime,
    max_idle_time: settings.maxIdleTime,
    loading_time: settings.loadingTime,
    time_buffer: settings.timeBuffer,
  };
}

/**
 * Получить настройки оптимизации (последние сохраненные)
 */
export async function getOptimizationSettings(): Promise<OptimizationSettings | null> {
  try {
    // Проверяем, что Supabase клиент настроен
    const supabaseUrl = (import.meta as unknown as { env: { VITE_SUPABASE_URL?: string } }).env.VITE_SUPABASE_URL;
    if (!supabaseUrl) {
      console.warn('Supabase URL не настроен, пропускаем загрузку настроек');
      return null;
    }

    // Добавляем таймаут для запроса
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Request timeout')), 5000)
    );

    const requestPromise = supabase
      .from('optimization_settings')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1);

    const { data, error } = await Promise.race([requestPromise, timeoutPromise]) as any;

    if (error) {
      throw error;
    }

    // Если нет записей, возвращаем null
    if (!data || data.length === 0) {
      return null;
    }

    return dbToSettings(data[0]);
  } catch (error: any) {
    // Игнорируем ошибку, если таблица не существует или нет доступа
    if (error?.code === 'PGRST116' || error?.code === '42P01') {
      return null;
    }
    // Игнорируем сетевые ошибки (DNS, таймауты и т.д.)
    if (error?.message?.includes('timeout') || 
        error?.message?.includes('ERR_NAME_NOT_RESOLVED') ||
        error?.message?.includes('Failed to fetch') ||
        error?.message?.includes('NetworkError')) {
      console.warn('Сетевая ошибка при загрузке настроек оптимизации, используем значения по умолчанию');
      return null;
    }
    console.error('Error fetching optimization settings:', error);
    return null; // Возвращаем null вместо throw, чтобы не ломать загрузку других данных
  }
}

/**
 * Сохранить настройки оптимизации
 */
export async function saveOptimizationSettings(
  settings: OptimizationSettings
): Promise<OptimizationSettings> {
  try {
    const dbData = settingsToDb(settings);
    dbData.updated_at = new Date().toISOString();

    // Пытаемся обновить последнюю запись или создать новую
    const { data: existingData } = await supabase
      .from('optimization_settings')
      .select('id')
      .order('updated_at', { ascending: false })
      .limit(1);
    
    const existing = existingData && existingData.length > 0 ? existingData[0] : null;

    let result;
    if (existing) {
      // Обновляем существующую запись
      const { data, error } = await supabase
        .from('optimization_settings')
        .update(dbData)
        .eq('id', existing.id)
        .select()
        .single();

      if (error) throw error;
      result = data;
    } else {
      // Создаем новую запись
      dbData.created_at = new Date().toISOString();
      const { data, error } = await supabase
        .from('optimization_settings')
        .insert(dbData)
        .select()
        .single();

      if (error) throw error;
      result = data;
    }

    return dbToSettings(result);
  } catch (error) {
    console.error('Error saving optimization settings:', error);
    throw error;
  }
}

