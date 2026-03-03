/**
 * Алгоритмический семантический маппинг столбцов БЕЗ использования ML моделей
 * Использует rule-based подход с ключевыми словами, синонимами, паттернами и анализом контекста
 */

// Расширенные ключевые слова и синонимы для каждого поля
const fieldSemanticKeywords: Record<string, {
  keywords: string[];
  patterns: RegExp[];
  valuePatterns: RegExp[];
  contextHints: string[];
}> = {
  type: {
    keywords: ['type', 'тип', 'вид', 'категория', 'category', 'point_type', 'point type', 'tip', 'vid', 'kategoriya'],
    patterns: [/^тип/i, /^type/i, /^вид/i, /^category/i],
    valuePatterns: [/depot|база|склад|pickup|забор|delivery|доставка/i],
    contextHints: ['depot', 'pickup', 'delivery', 'база', 'склад', 'забор', 'доставка']
  },
  address: {
    keywords: ['address', 'адрес', 'location', 'место', 'адресс', 'локация', 'адреса', 'locations', 'adres', 'adress', 'adr', 'lokatsiya', 'mesto', 'местонахождение', 'местоположение'],
    patterns: [/^адрес/i, /^address/i, /^location/i, /^место/i, /^локация/i],
    valuePatterns: [/ул\.|улица|street|проспект|пр\.|avenue|переулок|пер\.|дом|д\.|building|здание/i],
    contextHints: ['улица', 'street', 'дом', 'building', 'проспект', 'avenue']
  },
  coordinates_lat: {
    keywords: ['lat', 'latitude', 'широта', 'координата', 'координаты', 'y', 'coord_y', 'coord y', 'shirota', 'koordinata', 'koordinaty', 'шир'],
    patterns: [/^lat/i, /^широта/i, /^latitude/i, /coord.*y/i, /^y$/i],
    valuePatterns: [/^5[5-6]\.\d+$/, /^5[5-6],\d+$/], // Москва: 55-56
    contextHints: ['55', '56', 'latitude']
  },
  coordinates_lng: {
    keywords: ['lng', 'longitude', 'долгота', 'x', 'coord_x', 'coord x', 'lon', 'long', 'dolgota', 'longituda', 'долг'],
    patterns: [/^lng/i, /^долгота/i, /^longitude/i, /coord.*x/i, /^x$/i],
    valuePatterns: [/^3[7-8]\.\d+$/, /^3[7-8],\d+$/], // Москва: 37-38
    contextHints: ['37', '38', 'longitude']
  },
  time_window_start: {
    keywords: ['start', 'начало', 'time_start', 'time start', 'window_start', 'window start', 'от', 'с', 'from', 'start_time', 'start time', 'время_начала', 'время начала', 'nachalo', 'ot', 's', 'vremya_nachala'],
    patterns: [/начало/i, /^start/i, /^от$/i, /^с$/i, /^from/i, /window.*start/i],
    valuePatterns: [/^\d{1,2}:\d{2}$/, /^\d{1,2}:\d{2}:\d{2}$/],
    contextHints: ['09:00', '10:00', '08:00', 'начало', 'start']
  },
  time_window_end: {
    keywords: ['end', 'конец', 'time_end', 'time end', 'window_end', 'window end', 'до', 'to', 'end_time', 'end time', 'время_конца', 'время конца', 'konets', 'do', 'vremya_konca'],
    patterns: [/конец/i, /^end/i, /^до$/i, /^to$/i, /window.*end/i],
    valuePatterns: [/^\d{1,2}:\d{2}$/, /^\d{1,2}:\d{2}:\d{2}$/],
    contextHints: ['18:00', '20:00', '19:00', 'конец', 'end']
  },
  cargo_weight: {
    keywords: ['weight', 'вес', 'масса', 'кг', 'kg', 'cargo_weight', 'cargo weight', 'груз_вес', 'груз вес', 'ves', 'massa', 'gruz_ves'],
    patterns: [/вес/i, /^weight/i, /масса/i, /кг$/i, /^kg$/i, /cargo.*weight/i],
    valuePatterns: [/^\d+\.?\d*\s*(кг|kg)?$/i, /^\d+$/],
    contextHints: ['кг', 'kg', 'weight', 'вес']
  },
  cargo_volume: {
    keywords: ['volume', 'объем', 'объём', 'м3', 'm3', 'cargo_volume', 'cargo volume', 'груз_объем', 'груз объём', 'obyem', 'obyom', 'gruz_obyem'],
    patterns: [/объем/i, /объём/i, /^volume/i, /м3$/i, /^m3$/i, /cargo.*volume/i],
    valuePatterns: [/^\d+\.?\d*\s*(м3|m3)?$/i, /^\d+$/],
    contextHints: ['м3', 'm3', 'volume', 'объем']
  },
  cargo_type: {
    keywords: ['cargo_type', 'cargo type', 'тип_груза', 'тип груза', 'cargo', 'груз', 'product', 'товар', 'tip_gruza', 'gruz', 'tovar'],
    patterns: [/тип.*груз/i, /cargo.*type/i, /^cargo$/i, /^груз$/i, /^product/i],
    valuePatterns: [/.*/], // Любые значения
    contextHints: ['груз', 'cargo', 'товар', 'product']
  },
  priority: {
    keywords: ['priority', 'приоритет', 'важность', 'importance', 'urgent', 'срочность', 'prioritet', 'vazhnost', 'srochnost'],
    patterns: [/приоритет/i, /^priority/i, /важность/i, /срочность/i, /^urgent/i],
    valuePatterns: [/high|высок|urgent|срочн|low|низк|medium|средн/i],
    contextHints: ['high', 'low', 'medium', 'высокий', 'низкий', 'средний']
  },
  notes: {
    keywords: ['notes', 'note', 'комментарий', 'комментарии', 'comment', 'comments', 'примечание', 'примечания', 'описание', 'description', 'info', 'информация', 'kommentariy', 'primechanie', 'opisanie', 'informatsiya'],
    patterns: [/комментар/i, /^note/i, /примечан/i, /описан/i, /^comment/i, /^info$/i],
    valuePatterns: [/.*/], // Любые значения
    contextHints: ['комментарий', 'note', 'примечание']
  },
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
 * Нормализованное расстояние Левенштейна (0-1, где 1 - полное совпадение)
 */
function normalizedLevenshtein(str1: string, str2: string): number {
  const maxLen = Math.max(str1.length, str2.length);
  if (maxLen === 0) return 1.0;
  const distance = levenshteinDistance(str1, str2);
  return 1 - (distance / maxLen);
}

/**
 * Нормализует строку для сравнения
 */
function normalizeString(str: string): string {
  return str.toLowerCase()
    .trim()
    .replace(/[_\s-]/g, '')
    .replace(/[ёе]/g, 'е')
    .replace(/[ъь]/g, '');
}

/**
 * Проверяет совпадение по ключевым словам
 */
function matchKeywords(columnName: string, keywords: string[]): number {
  const normalized = normalizeString(columnName);
  let maxScore = 0;

  for (const keyword of keywords) {
    const normalizedKeyword = normalizeString(keyword);
    
    // Точное совпадение
    if (normalized === normalizedKeyword) {
      return 1.0;
    }
    
    // Содержит ключевое слово (или наоборот)
    if (normalized.includes(normalizedKeyword) || normalizedKeyword.includes(normalized)) {
      maxScore = Math.max(maxScore, 0.9);
    }
    
    // Fuzzy matching через Левенштейна
    const similarity = normalizedLevenshtein(normalized, normalizedKeyword);
    if (similarity > 0.7) {
      maxScore = Math.max(maxScore, similarity * 0.95);
    }
    
    // Частичное совпадение (минимум 3 символа)
    if (normalized.length >= 3 && normalizedKeyword.length >= 3) {
      const minLen = Math.min(normalized.length, normalizedKeyword.length);
      if (normalized.substring(0, minLen) === normalizedKeyword.substring(0, minLen)) {
        maxScore = Math.max(maxScore, 0.8);
      }
    }
  }

  return maxScore;
}

/**
 * Проверяет совпадение по паттернам (regex)
 */
function matchPatterns(columnName: string, patterns: RegExp[]): number {
  for (const pattern of patterns) {
    if (pattern.test(columnName)) {
      return 0.95; // Высокий балл за паттерн
    }
  }
  return 0;
}

/**
 * Проверяет совпадение значений с ожидаемыми паттернами
 */
function matchValuePatterns(value: string | number | null | undefined, valuePatterns: RegExp[]): number {
  if (value === null || value === undefined) return 0;
  
  const valueStr = String(value).trim();
  if (valueStr === '') return 0;
  
  for (const pattern of valuePatterns) {
    if (pattern.test(valueStr)) {
      return 0.9; // Высокий балл за совпадение паттерна значения
    }
  }
  
  return 0;
}

/**
 * Проверяет контекстные подсказки в значениях
 */
function matchContextHints(value: string | number | null | undefined, contextHints: string[]): number {
  if (value === null || value === undefined) return 0;
  
  const valueStr = String(value).toLowerCase();
  
  for (const hint of contextHints) {
    if (valueStr.includes(hint.toLowerCase())) {
      return 0.7; // Средний балл за контекстную подсказку
    }
  }
  
  return 0;
}

/**
 * Алгоритмический семантический маппинг столбца к полю
 */
export async function semanticMapColumn(
  columnName: string,
  sampleValue?: string | number | null
): Promise<{ field: string; score: number }[]> {
  const scores: { field: string; score: number }[] = [];
  const normalizedColumn = columnName.toLowerCase().trim();
  
  console.log(`🔍 Алгоритмический анализ столбца: "${columnName}"`);
  
  for (const [field, config] of Object.entries(fieldSemanticKeywords)) {
    let totalScore = 0;
    let factors = 0;
    
    // 1. Проверка ключевых слов (вес: 40%)
    const keywordScore = matchKeywords(normalizedColumn, config.keywords);
    if (keywordScore > 0) {
      totalScore += keywordScore * 0.4;
      factors += 0.4;
    }
    
    // 2. Проверка паттернов (вес: 30%)
    const patternScore = matchPatterns(normalizedColumn, config.patterns);
    if (patternScore > 0) {
      totalScore += patternScore * 0.3;
      factors += 0.3;
    }
    
    // 3. Проверка паттернов значений (вес: 20%)
    if (sampleValue !== null && sampleValue !== undefined) {
      const valuePatternScore = matchValuePatterns(sampleValue, config.valuePatterns);
      if (valuePatternScore > 0) {
        totalScore += valuePatternScore * 0.2;
        factors += 0.2;
      }
      
      // 4. Проверка контекстных подсказок (вес: 10%)
      const contextScore = matchContextHints(sampleValue, config.contextHints);
      if (contextScore > 0) {
        totalScore += contextScore * 0.1;
        factors += 0.1;
      }
    }
    
    // Нормализуем score (если не все факторы были учтены)
    const finalScore = factors > 0 ? totalScore / factors : 0;
    
    if (finalScore > 0.3) { // Минимальный порог
      scores.push({ field, score: finalScore });
    }
  }
  
  // Сортируем по убыванию схожести
  scores.sort((a, b) => b.score - a.score);
  
  console.log(`📊 Алгоритмические результаты для "${columnName}":`, 
    scores.slice(0, 3).map(s => `${s.field} (${(s.score * 100).toFixed(1)}%)`).join(', '));
  
  return scores;
}

/**
 * Массовый алгоритмический семантический маппинг для всех столбцов
 */
export async function semanticMapColumns(
  columns: string[],
  sampleRows: Record<string, any>[] = []
): Promise<Record<string, { field: string; score: number }[]>> {
  const results: Record<string, { field: string; score: number }[]> = {};
  
  console.log('🔍 Алгоритмический анализ столбцов (без ML моделей)...');
  
  // Обрабатываем столбцы
  for (const column of columns) {
    try {
      // Берем пример значения из первых строк
      const sampleValue = sampleRows.length > 0 ? sampleRows[0][column] : null;
      const scores = await semanticMapColumn(column, sampleValue);
      results[column] = scores;
    } catch (error) {
      console.error(`❌ Ошибка при анализе столбца "${column}":`, error);
      results[column] = [];
    }
  }
  
  return results;
}
