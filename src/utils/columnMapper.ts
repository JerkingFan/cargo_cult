/**
 * Утилита для автоматического определения соответствия столбцов CSV/Excel
 * к полям таблицы delivery_points
 */

export type DeliveryPointField = 
  | 'type'
  | 'address'
  | 'coordinates_lat'
  | 'coordinates_lng'
  | 'time_window_start'
  | 'time_window_end'
  | 'cargo_weight'
  | 'cargo_volume'
  | 'cargo_type'
  | 'priority'
  | 'notes';

export interface ColumnMapping {
  [csvColumn: string]: DeliveryPointField | null;
}

/**
 * Ключевые слова для определения типа столбца
 */
const fieldKeywords: Record<DeliveryPointField, string[]> = {
  type: ['type', 'тип', 'вид', 'категория', 'category', 'point_type', 'point type', 'tip', 'vid'],
  address: ['address', 'адрес', 'location', 'место', 'адресс', 'локация', 'адреса', 'locations', 'adres', 'adress', 'adr', 'lokatsiya', 'mesto'],
  coordinates_lat: ['lat', 'latitude', 'широта', 'координата', 'координаты', 'y', 'coord_y', 'coord y', 'shirota', 'koordinata', 'koordinaty'],
  coordinates_lng: ['lng', 'longitude', 'долгота', 'x', 'coord_x', 'coord x', 'lon', 'long', 'dolgota', 'longituda'],
  time_window_start: ['start', 'начало', 'time_start', 'time start', 'window_start', 'window start', 'от', 'с', 'from', 'start_time', 'start time', 'время_начала', 'время начала', 'nachalo', 'ot', 's', 'vremya_nachala'],
  time_window_end: ['end', 'конец', 'time_end', 'time end', 'window_end', 'window end', 'до', 'to', 'end_time', 'end time', 'время_конца', 'время конца', 'konets', 'do', 'vremya_konca'],
  cargo_weight: ['weight', 'вес', 'масса', 'кг', 'kg', 'cargo_weight', 'cargo weight', 'груз_вес', 'груз вес', 'ves', 'massa', 'gruz_ves'],
  cargo_volume: ['volume', 'объем', 'объём', 'м3', 'm3', 'cargo_volume', 'cargo volume', 'груз_объем', 'груз объём', 'obyem', 'obyom', 'gruz_obyem'],
  cargo_type: ['cargo_type', 'cargo type', 'тип_груза', 'тип груза', 'cargo', 'груз', 'product', 'товар', 'tip_gruza', 'gruz', 'tovar'],
  priority: ['priority', 'приоритет', 'важность', 'importance', 'urgent', 'срочность', 'prioritet', 'vazhnost', 'srochnost'],
  notes: ['notes', 'note', 'комментарий', 'комментарии', 'comment', 'comments', 'примечание', 'примечания', 'описание', 'description', 'info', 'информация', 'kommentariy', 'primechanie', 'opisanie', 'informatsiya'],
};

/**
 * Вычисляет расстояние Левенштейна (редакционное расстояние)
 */
function levenshteinDistance(str1: string, str2: string): number {
  const matrix: number[][] = [];
  const len1 = str1.length;
  const len2 = str2.length;

  if (len1 === 0) return len2;
  if (len2 === 0) return len1;

  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,      // удаление
        matrix[i][j - 1] + 1,      // вставка
        matrix[i - 1][j - 1] + cost // замена
      );
    }
  }

  return matrix[len1][len2];
}

/**
 * Вычисляет нормализованное расстояние (0-1, где 1 - полное совпадение)
 */
function normalizedLevenshtein(str1: string, str2: string): number {
  const maxLen = Math.max(str1.length, str2.length);
  if (maxLen === 0) return 1.0;
  const distance = levenshteinDistance(str1, str2);
  return 1 - (distance / maxLen);
}

/**
 * Вычисляет схожесть строки с ключевыми словами (улучшенная версия с fuzzy matching)
 */
function calculateSimilarity(str: string, keywords: string[]): number {
  const normalized = str.toLowerCase().trim().replace(/[_\s-]/g, '');
  let maxScore = 0;

  for (const keyword of keywords) {
    const normalizedKeyword = keyword.toLowerCase().replace(/[_\s-]/g, '');
    
    // Точное совпадение
    if (normalized === normalizedKeyword) {
      return 1.0;
    }
    
    // Содержит ключевое слово (или наоборот)
    if (normalized.includes(normalizedKeyword) || normalizedKeyword.includes(normalized)) {
      maxScore = Math.max(maxScore, 0.85);
    }
    
    // Используем расстояние Левенштейна для fuzzy matching
    const levenshteinScore = normalizedLevenshtein(normalized, normalizedKeyword);
    if (levenshteinScore > 0.6) {
      // Если расстояние небольшое (высокая схожесть), используем этот результат
      maxScore = Math.max(maxScore, levenshteinScore * 0.9);
    }
    
    // Проверяем частичные совпадения (минимум 3 символа)
    if (normalized.length >= 3 && normalizedKeyword.length >= 3) {
      // Проверяем, начинается ли строка с ключевого слова или наоборот
      if (normalized.startsWith(normalizedKeyword.substring(0, Math.min(4, normalizedKeyword.length))) ||
          normalizedKeyword.startsWith(normalized.substring(0, Math.min(4, normalized.length)))) {
        maxScore = Math.max(maxScore, 0.75);
      }
      
      // Подсчет общих символов
      const commonChars = normalized.split('').filter(char => normalizedKeyword.includes(char)).length;
      const charSimilarity = commonChars / Math.max(normalized.length, normalizedKeyword.length);
      if (charSimilarity > 0.5) {
        maxScore = Math.max(maxScore, charSimilarity * 0.7);
      }
    }
  }

  return maxScore;
}

/**
 * Автоматически определяет маппинг столбцов CSV/Excel к полям delivery_points
 * Использует комбинацию fuzzy matching и AI-семантического поиска
 */
export async function autoMapColumns(
  csvColumns: string[],
  sampleRows: Record<string, any>[] = [],
  useAI: boolean = false // Отключено, т.к. не работает из-за CORS
): Promise<ColumnMapping> {
  const mapping: ColumnMapping = {};
  const usedFields = new Set<DeliveryPointField>();

  // Сначала ищем точные совпадения
  for (const csvColumn of csvColumns) {
    const normalized = csvColumn.toLowerCase().trim();
    
    for (const [field, keywords] of Object.entries(fieldKeywords)) {
      if (keywords.some(keyword => normalized === keyword.toLowerCase())) {
        mapping[csvColumn] = field as DeliveryPointField;
        usedFields.add(field as DeliveryPointField);
        break;
      }
    }
  }

  // Используем улучшенный семантический поиск (без загрузки модели)
  // Анализируем контекст столбцов на основе примеров данных
  if (sampleRows.length > 0) {
    console.log('🔍 Анализ контекста столбцов на основе примеров данных...');
    const unmappedColumns = csvColumns.filter(col => !mapping[col]);
    
    for (const column of unmappedColumns) {
      // Берем примеры значений из этого столбца
      const sampleValues = sampleRows
        .map(row => String(row[column] || ''))
        .filter(v => v && v.length > 0)
        .slice(0, 3); // Берем первые 3 непустых значения
      
      if (sampleValues.length === 0) continue;
      
      const columnContext = `${column} ${sampleValues.join(' ')}`.toLowerCase();
      
      let bestMatch: { field: DeliveryPointField; score: number } | null = null;
      
      // Анализируем контекст для каждого поля
      for (const [field, keywords] of Object.entries(fieldKeywords)) {
        if (usedFields.has(field as DeliveryPointField)) continue;
        
        // Проверяем, содержит ли контекст ключевые слова
        let score = 0;
        let matches = 0;
        
        for (const keyword of keywords) {
          const keywordLower = keyword.toLowerCase();
          
          // Точное совпадение в названии столбца
          if (column.toLowerCase().includes(keywordLower) || keywordLower.includes(column.toLowerCase())) {
            score += 0.4;
            matches++;
          }
          
          // Совпадение в примерах значений
          for (const value of sampleValues) {
            const valueLower = value.toLowerCase();
            if (valueLower.includes(keywordLower) || keywordLower.includes(valueLower)) {
              score += 0.3;
              matches++;
            }
          }
        }
        
        // Нормализуем score
        if (matches > 0) {
          score = Math.min(score / matches, 1.0);
          
          // Дополнительный бонус за множественные совпадения
          if (matches >= 2) {
            score = Math.min(score * 1.2, 1.0);
          }
          
          if (score > 0.3 && (!bestMatch || score > bestMatch.score)) {
            bestMatch = { field: field as DeliveryPointField, score };
          }
        }
      }
      
      if (bestMatch && bestMatch.score > 0.4) {
        console.log(`✅ Контекстный анализ: "${column}" → ${bestMatch.field} (уверенность: ${(bestMatch.score * 100).toFixed(1)}%)`);
        mapping[column] = bestMatch.field;
        usedFields.add(bestMatch.field);
      }
    }
  }

  // Затем ищем по схожести для оставшихся столбцов (fuzzy matching)
  for (const csvColumn of csvColumns) {
    if (mapping[csvColumn]) continue; // Уже замаплен

    let bestMatch: { field: DeliveryPointField; score: number } | null = null;

    for (const [field, keywords] of Object.entries(fieldKeywords)) {
      if (usedFields.has(field as DeliveryPointField)) continue; // Поле уже использовано

      const score = calculateSimilarity(csvColumn, keywords);
      if (score > 0.4 && (!bestMatch || score > bestMatch.score)) {
        bestMatch = { field: field as DeliveryPointField, score };
      }
    }

    // Снижаем порог до 40% для лучшего распознавания опечаток
    if (bestMatch && bestMatch.score > 0.4) {
      console.log(`✅ Fuzzy matching: "${csvColumn}" → ${bestMatch.field} (уверенность: ${(bestMatch.score * 100).toFixed(1)}%)`);
      mapping[csvColumn] = bestMatch.field;
      usedFields.add(bestMatch.field);
    } else {
      mapping[csvColumn] = null; // Не удалось определить
    }
  }

  return mapping;
}

/**
 * Нормализует значение для поля type
 */
export function normalizeType(value: string): 'depot' | 'pickup' | 'delivery' {
  const normalized = value.toLowerCase().trim();
  
  if (normalized.includes('depot') || normalized.includes('база') || normalized.includes('склад')) {
    return 'depot';
  }
  if (normalized.includes('pickup') || normalized.includes('забор') || normalized.includes('забрать')) {
    return 'pickup';
  }
  return 'delivery'; // По умолчанию
}

/**
 * Нормализует значение для поля priority
 */
export function normalizePriority(value: string): 'low' | 'medium' | 'high' {
  const normalized = value.toLowerCase().trim();
  
  if (normalized.includes('high') || normalized.includes('высок') || normalized.includes('urgent') || normalized.includes('срочн')) {
    return 'high';
  }
  if (normalized.includes('low') || normalized.includes('низк') || normalized.includes('низкий')) {
    return 'low';
  }
  return 'medium'; // По умолчанию
}

/**
 * Парсит координаты из различных форматов
 */
export function parseCoordinates(
  latValue: string | number | null | undefined,
  lngValue: string | number | null | undefined
): [number, number] | null {
  if (latValue === null || latValue === undefined || lngValue === null || lngValue === undefined) {
    return null;
  }

  const lat = typeof latValue === 'string' ? parseFloat(latValue.replace(',', '.')) : latValue;
  const lng = typeof lngValue === 'string' ? parseFloat(lngValue.replace(',', '.')) : lngValue;

  if (isNaN(lat) || isNaN(lng)) {
    return null;
  }

  // Проверяем диапазон для Москвы (примерно)
  if (lat < 55.0 || lat > 56.0 || lng < 37.0 || lng > 38.0) {
    // Может быть, координаты перепутаны местами?
    if (lng >= 55.0 && lng <= 56.0 && lat >= 37.0 && lat <= 38.0) {
      return [lng, lat]; // Меняем местами
    }
  }

  return [lat, lng];
}

/**
 * Парсит время из различных форматов (HH:mm, HH:mm:ss, и т.д.)
 */
export function parseTime(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const str = String(value).trim();
  
  // Формат HH:mm
  if (/^\d{1,2}:\d{2}$/.test(str)) {
    return str;
  }
  
  // Формат HH:mm:ss
  if (/^\d{1,2}:\d{2}:\d{2}$/.test(str)) {
    return str.substring(0, 5);
  }
  
  // Формат HHmm
  if (/^\d{3,4}$/.test(str)) {
    const padded = str.padStart(4, '0');
    return `${padded.substring(0, 2)}:${padded.substring(2)}`;
  }

  return null;
}

