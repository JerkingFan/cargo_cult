/**
 * Утилита для парсинга CSV и Excel файлов
 */

import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { ColumnMapping, DeliveryPointField, autoMapColumns, normalizeType, normalizePriority, parseCoordinates, parseTime } from './columnMapper';

export interface ParsedRow {
  [key: string]: string | number | null;
}

export interface ParsedFileData {
  columns: string[];
  rows: ParsedRow[];
  mapping: ColumnMapping;
}

/**
 * Извлекает структурированные данные из одной колонки
 */
function extractFromSingleColumn(rows: ParsedRow[], columnName: string): { columns: string[], rows: ParsedRow[] } {
  console.log(`🔍 Извлечение данных из колонки "${columnName}" (${rows.length} строк)`);
  const extractedColumns = new Set<string>();
  const extractedRows: ParsedRow[] = [];
  
  for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
    const row = rows[rowIdx];
    const value = String(row[columnName] || '').trim();
    if (!value) continue;
    
    if (rowIdx === 0) {
      console.log(`📝 Первая строка для анализа: ${value.substring(0, 200)}...`);
    }
    
    const parsedRow: ParsedRow = {};
    
    // Пытаемся распарсить структурированную строку
    // Формат: UUID, type, "address", [coords], time1, time2, weight, volume, cargo_type, priority, notes, timestamps...
    
    // Разбиваем на части, учитывая кавычки и квадратные скобки
    const parts: string[] = [];
    let currentPart = '';
    let inQuotes = false;
    let inBrackets = false;
    
    for (let i = 0; i < value.length; i++) {
      const char = value[i];
      
      if (char === '"' && !inBrackets) {
        inQuotes = !inQuotes;
        currentPart += char;
      } else if (char === '[' && !inQuotes) {
        inBrackets = true;
        currentPart += char;
      } else if (char === ']' && !inQuotes) {
        inBrackets = false;
        currentPart += char;
      } else if (char === ',' && !inQuotes && !inBrackets) {
        parts.push(currentPart.trim());
        currentPart = '';
      } else {
        currentPart += char;
      }
    }
    if (currentPart.trim()) {
      parts.push(currentPart.trim());
    }
    
    if (parts.length < 3) {
      // Не удалось распарсить, пропускаем
      continue;
    }
    
    let partIndex = 0;
    
    // UUID (первое поле, формат: 01642f40-9329-49e3-a0c6-8d1ea51df058)
    if (partIndex < parts.length && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parts[partIndex])) {
      extractedColumns.add('id');
      parsedRow['id'] = parts[partIndex];
      partIndex++;
    }
    
    // Type (delivery, pickup, depot)
    if (partIndex < parts.length && ['delivery', 'pickup', 'depot'].includes(parts[partIndex].toLowerCase())) {
      extractedColumns.add('type');
      parsedRow['type'] = parts[partIndex].toLowerCase();
      partIndex++;
    }
    
    // Address (в кавычках или без)
    if (partIndex < parts.length) {
      let address = parts[partIndex];
      if (address.startsWith('"') && address.endsWith('"')) {
        address = address.substring(1, address.length - 1);
      }
      // Проверяем, что это не координаты и не время
      if (!address.match(/^\[[\d.]+,?\s*[\d.]+\]$/) && !address.match(/^\d{1,2}:\d{2}$/)) {
        extractedColumns.add('address');
        parsedRow['address'] = address;
        partIndex++;
      }
    }
    
    // Coordinates [lat, lng]
    if (partIndex < parts.length && parts[partIndex].startsWith('[') && parts[partIndex].endsWith(']')) {
      const coords = parts[partIndex].replace(/[\[\]]/g, '');
      const coordParts = coords.split(',').map(p => p.trim());
      if (coordParts.length === 2) {
        const lat = parseFloat(coordParts[0]);
        const lng = parseFloat(coordParts[1]);
        if (!isNaN(lat) && !isNaN(lng)) {
          extractedColumns.add('coordinates_lat');
          extractedColumns.add('coordinates_lng');
          parsedRow['coordinates_lat'] = lat;
          parsedRow['coordinates_lng'] = lng;
        }
      }
      partIndex++;
    }
    
    // Time window (два времени подряд)
    if (partIndex < parts.length && /^\d{1,2}:\d{2}$/.test(parts[partIndex])) {
      extractedColumns.add('time_window_start');
      parsedRow['time_window_start'] = parts[partIndex];
      partIndex++;
      if (partIndex < parts.length && /^\d{1,2}:\d{2}$/.test(parts[partIndex])) {
        extractedColumns.add('time_window_end');
        parsedRow['time_window_end'] = parts[partIndex];
        partIndex++;
      }
    }
    
    // Weight (целое число, обычно > 100)
    if (partIndex < parts.length && /^\d+$/.test(parts[partIndex])) {
      const weight = parseFloat(parts[partIndex]);
      if (weight > 10 && weight < 100000) {
        extractedColumns.add('cargo_weight');
        parsedRow['cargo_weight'] = weight;
        partIndex++;
      }
    }
    
    // Volume (число с точкой, обычно < 100)
    if (partIndex < parts.length && /^\d+\.?\d*$/.test(parts[partIndex])) {
      const volume = parseFloat(parts[partIndex]);
      if (volume > 0 && volume < 1000) {
        extractedColumns.add('cargo_volume');
        parsedRow['cargo_volume'] = volume;
        partIndex++;
      }
    }
    
    // Cargo type (текст, не число и не время)
    if (partIndex < parts.length) {
      const cargoType = parts[partIndex];
      if (!cargoType.match(/^\d+\.?\d*$/) && !cargoType.match(/^\d{1,2}:\d{2}$/) && !cargoType.match(/^\d{4}-\d{2}-\d{2}/)) {
        extractedColumns.add('cargo_type');
        parsedRow['cargo_type'] = cargoType.replace(/^["']|["']$/g, '');
        partIndex++;
      }
    }
    
    // Priority (low, medium, high)
    if (partIndex < parts.length && ['low', 'medium', 'high'].includes(parts[partIndex].toLowerCase())) {
      extractedColumns.add('priority');
      parsedRow['priority'] = parts[partIndex].toLowerCase();
      partIndex++;
    }
    
    // Notes (остальное, пропускаем timestamps)
    const remainingParts: string[] = [];
    for (let i = partIndex; i < parts.length; i++) {
      const part = parts[i];
      // Пропускаем timestamps
      if (!part.match(/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/)) {
        remainingParts.push(part.replace(/^["']|["']$/g, ''));
      }
    }
    
    if (remainingParts.length > 0) {
      extractedColumns.add('notes');
      parsedRow['notes'] = remainingParts.join(', ');
    }
    
    if (Object.keys(parsedRow).length > 1) {
      extractedRows.push(parsedRow);
      if (rowIdx === 0) {
        console.log(`✅ Извлечено из первой строки:`, parsedRow);
      }
    } else if (rowIdx === 0) {
      console.warn(`⚠️ Не удалось извлечь данные из первой строки. Частей: ${parts.length}`);
    }
  }
  
  const result = {
    columns: Array.from(extractedColumns),
    rows: extractedRows
  };
  
  console.log(`📊 Результат извлечения: ${result.columns.length} столбцов, ${result.rows.length} строк`);
  console.log(`📋 Столбцы:`, result.columns);
  
  return result;
}

/**
 * Определяет разделитель CSV файла
 */
function detectDelimiter(text: string): string {
  // Берем первые несколько строк для анализа
  const sample = text.substring(0, Math.min(1000, text.length));
  
  // Считаем частоту разных разделителей
  const delimiters = [',', ';', '\t', '|'];
  const counts: Record<string, number> = {};
  
  for (const delim of delimiters) {
    const lines = sample.split('\n').slice(0, 5);
    let totalCount = 0;
    for (const line of lines) {
      if (line.trim()) {
        totalCount += (line.match(new RegExp(`\\${delim}`, 'g')) || []).length;
      }
    }
    counts[delim] = totalCount;
  }
  
  // Выбираем разделитель с максимальной частотой
  let bestDelimiter = ',';
  let maxCount = 0;
  for (const [delim, count] of Object.entries(counts)) {
    if (count > maxCount) {
      maxCount = count;
      bestDelimiter = delim;
    }
  }
  
  return bestDelimiter;
}

/**
 * Парсит CSV файл с поддержкой разных кодировок и разделителей
 */
export async function parseCSVFile(file: File): Promise<ParsedFileData> {
  return new Promise((resolve, reject) => {
    // Сначала пробуем UTF-8
    const tryParse = async (encoding: string = 'UTF-8', delimiter?: string) => {
      // Если разделитель не указан, читаем файл для определения
      if (!delimiter) {
        const reader = new FileReader();
        reader.onload = (e) => {
          const text = e.target?.result as string;
          const detectedDelimiter = detectDelimiter(text);
          tryParse(encoding, detectedDelimiter);
        };
        reader.onerror = () => {
          // Если не удалось прочитать, пробуем с запятой
          tryParse(encoding, ',');
        };
        reader.readAsText(file, encoding);
        return;
      }
      
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        encoding: encoding,
        delimiter: delimiter,
        quoteChar: '"',
        escapeChar: '"',
        newline: '\n',
        transformHeader: (header) => {
          // Очищаем заголовки от лишних пробелов и символов
          return header.trim().replace(/^["']|["']$/g, '');
        },
        complete: async (results) => {
          // Проверяем, есть ли проблемы с кодировкой (кракозябры)
          const hasEncodingIssues = results.data.some((row: any) => {
            const values = Object.values(row).join('');
            // Проверяем на наличие типичных признаков неправильной кодировки
            return /[]/.test(values) || (values.length > 0 && !/[\u0000-\u007F\u0080-\u00FF\u0100-\u017F\u0180-\u024F\u1E00-\u1EFF\u0400-\u04FF]/.test(values) && /[А-Яа-я]/.test(file.name));
          });

          if (hasEncodingIssues && encoding === 'UTF-8') {
            // Пробуем Windows-1251 (кириллица)
            tryParse('Windows-1251');
            return;
          }

          if (results.errors.length > 0 && results.data.length === 0) {
            reject(new Error(`Ошибка парсинга CSV: ${results.errors[0].message}`));
            return;
          }

          const rows = results.data as ParsedRow[];
          let columns = results.meta.fields || [];

          // Проверяем, не все ли данные в одной колонке
          if (columns.length === 1 && rows.length > 0) {
            const firstRow = rows[0];
            const firstValue = String(firstRow[columns[0]] || '');
            
            // Если значение содержит много запятых, возможно это неправильно распарсенный CSV
            if (firstValue.split(',').length > 5) {
              console.warn('⚠️ Все данные в одной колонке. Извлекаем структуру...');
              
              // Сразу пытаемся извлечь данные из одной колонки
              const extractedData = extractFromSingleColumn(rows, columns[0]);
              
              if (extractedData.columns.length > 1 && extractedData.rows.length > 0) {
                columns = extractedData.columns;
                rows.splice(0, rows.length, ...extractedData.rows);
                console.log('✅ Успешно извлечены столбцы:', columns);
              } else {
                // Если не получилось, пробуем другие разделители
                console.warn('⚠️ Не удалось извлечь. Пробуем другие разделители...');
                const alternativeDelimiters = [';', '\t', '|'];
                for (const altDelim of alternativeDelimiters) {
                  if (altDelim !== delimiter) {
                    tryParse(encoding, altDelim);
                    return;
                  }
                }
              }
            } else if (firstValue.includes(',') && firstValue.split(',').length > 3) {
              // Если это JSON-подобная структура в одной колонке, пытаемся распарсить
              console.warn('⚠️ Обнаружены данные в одной колонке. Пытаемся извлечь структуру...');
              
              // Пытаемся извлечь данные из структурированной строки
              try {
                const parsedRows: ParsedRow[] = [];
                const extractedColumns = new Set<string>();
                
                for (const row of rows) {
                  const value = String(row[columns[0]] || '').trim();
                  
                  // Пытаемся распарсить как JSON
                  let jsonData: any = null;
                  try {
                    // Если это полный JSON объект
                    if (value.startsWith('{') || value.startsWith('[')) {
                      jsonData = JSON.parse(value);
                    }
                  } catch (e) {
                    // Не JSON, продолжаем
                  }
                  
                  if (jsonData && typeof jsonData === 'object') {
                    // Это JSON объект
                    const parsedRow: ParsedRow = {};
                    for (const [key, val] of Object.entries(jsonData)) {
                      extractedColumns.add(key);
                      parsedRow[key] = val as any;
                    }
                    parsedRows.push(parsedRow);
                  } else {
                    // Пытаемся извлечь данные по паттернам
                    // Формат: UUID, type, "address", [coords], time, weight, volume, cargo_type, priority, notes
                    // ВАЖНО: Разбиваем с учетом кавычек и квадратных скобок
                    const parts: string[] = [];
                    let currentPart = '';
                    let inQuotes = false;
                    let inBrackets = false;
                    
                    for (let i = 0; i < value.length; i++) {
                      const char = value[i];
                      
                      if (char === '"' && !inBrackets) {
                        inQuotes = !inQuotes;
                        currentPart += char;
                      } else if (char === '[' && !inQuotes) {
                        inBrackets = true;
                        currentPart += char;
                      } else if (char === ']' && !inQuotes) {
                        inBrackets = false;
                        currentPart += char;
                      } else if (char === ',' && !inQuotes && !inBrackets) {
                        parts.push(currentPart.trim());
                        currentPart = '';
                      } else {
                        currentPart += char;
                      }
                    }
                    if (currentPart.trim()) {
                      parts.push(currentPart.trim());
                    }
                    
                    if (parts.length >= 3) {
                      const parsedRow: ParsedRow = {};
                      let partIndex = 0;
                      
                      // UUID (первое поле)
                      if (parts[partIndex] && /^[0-9a-f-]{36}$/i.test(parts[partIndex])) {
                        extractedColumns.add('id');
                        parsedRow['id'] = parts[partIndex];
                        partIndex++;
                      }
                      
                      // Type
                      if (parts[partIndex] && ['delivery', 'pickup', 'depot'].includes(parts[partIndex].toLowerCase())) {
                        extractedColumns.add('type');
                        parsedRow['type'] = parts[partIndex];
                        partIndex++;
                      }
                      
                      // Address (может быть в кавычках)
                      if (parts[partIndex] && parts[partIndex].startsWith('"')) {
                        let address = parts[partIndex].substring(1);
                        partIndex++;
                        // Собираем адрес пока не закроется кавычка
                        while (partIndex < parts.length && !address.endsWith('"')) {
                          address += ', ' + parts[partIndex];
                          partIndex++;
                        }
                        address = address.replace(/"$/, '');
                        extractedColumns.add('address');
                        parsedRow['address'] = address;
                      } else if (parts[partIndex] && !parts[partIndex].startsWith('[')) {
                        extractedColumns.add('address');
                        parsedRow['address'] = parts[partIndex];
                        partIndex++;
                      }
                      
                      // Coordinates [lat, lng]
                      if (partIndex < parts.length && parts[partIndex].startsWith('[')) {
                        let coords = parts[partIndex];
                        partIndex++;
                        while (partIndex < parts.length && !coords.endsWith(']')) {
                          coords += ',' + parts[partIndex];
                          partIndex++;
                        }
                        const coordMatch = coords.match(/\[([\d.]+),\s*([\d.]+)\]/);
                        if (coordMatch) {
                          extractedColumns.add('coordinates_lat');
                          extractedColumns.add('coordinates_lng');
                          parsedRow['coordinates_lat'] = parseFloat(coordMatch[1]);
                          parsedRow['coordinates_lng'] = parseFloat(coordMatch[2]);
                        }
                      }
                      
                      // Time window (два времени через запятую)
                      if (partIndex < parts.length && /^\d{1,2}:\d{2}$/.test(parts[partIndex])) {
                        extractedColumns.add('time_window_start');
                        parsedRow['time_window_start'] = parts[partIndex];
                        partIndex++;
                        if (partIndex < parts.length && /^\d{1,2}:\d{2}$/.test(parts[partIndex])) {
                          extractedColumns.add('time_window_end');
                          parsedRow['time_window_end'] = parts[partIndex];
                          partIndex++;
                        }
                      }
                      
                      // Weight (число)
                      if (partIndex < parts.length && /^\d+$/.test(parts[partIndex])) {
                        extractedColumns.add('cargo_weight');
                        parsedRow['cargo_weight'] = parseFloat(parts[partIndex]);
                        partIndex++;
                      }
                      
                      // Volume (число с точкой)
                      if (partIndex < parts.length && /^\d+\.?\d*$/.test(parts[partIndex])) {
                        extractedColumns.add('cargo_volume');
                        parsedRow['cargo_volume'] = parseFloat(parts[partIndex]);
                        partIndex++;
                      }
                      
                      // Cargo type (текст)
                      if (partIndex < parts.length) {
                        extractedColumns.add('cargo_type');
                        parsedRow['cargo_type'] = parts[partIndex];
                        partIndex++;
                      }
                      
                      // Priority
                      if (partIndex < parts.length && ['low', 'medium', 'high'].includes(parts[partIndex].toLowerCase())) {
                        extractedColumns.add('priority');
                        parsedRow['priority'] = parts[partIndex];
                        partIndex++;
                      }
                      
                      // Notes (остальное)
                      if (partIndex < parts.length) {
                        extractedColumns.add('notes');
                        parsedRow['notes'] = parts.slice(partIndex).join(', ');
                      }
                      
                      if (Object.keys(parsedRow).length > 1) {
                        parsedRows.push(parsedRow);
                      }
                    }
                  }
                }
                
                if (extractedColumns.size > 1 && parsedRows.length > 0) {
                  columns = Array.from(extractedColumns);
                  rows.splice(0, rows.length, ...parsedRows);
                  console.log('✅ Успешно извлечены столбцы из структурированных данных:', columns);
                }
              } catch (e) {
                console.error('Ошибка при парсинге структурированных данных:', e);
              }
            }
          }

          if (columns.length === 0) {
            reject(new Error('CSV файл не содержит столбцов'));
            return;
          }

          // Финальная проверка: если все еще одна колонка с данными через запятую
          if (columns.length === 1 && rows.length > 0) {
            const firstRow = rows[0];
            const firstValue = String(firstRow[columns[0]] || '');
            
            // Если только одна колонка и в ней много данных через запятую - извлекаем
            if (firstValue.includes(',') && firstValue.split(',').length > 5) {
              console.warn('⚠️ Финальная проверка: все данные в одной колонке. Извлекаем...');
              
              const extractedData = extractFromSingleColumn(rows, columns[0]);
              
              if (extractedData.columns.length > 1 && extractedData.rows.length > 0) {
                columns = extractedData.columns;
                // Полностью заменяем rows
                rows.length = 0;
                rows.push(...extractedData.rows);
                console.log('✅ Финальное извлечение успешно. Столбцы:', columns, 'Строк:', rows.length);
              } else {
                console.error('❌ Не удалось извлечь данные из одной колонки');
              }
            }
          }

          try {
            // Берем первые 5 строк как примеры для контекстного анализа
            const sampleRows = rows.slice(0, 5);
            const mapping = await autoMapColumns(columns, sampleRows, false); // AI отключен

            resolve({
              columns,
              rows,
              mapping,
            });
          } catch (error: any) {
            reject(new Error(`Ошибка при маппинге столбцов: ${error.message}`));
          }
        },
        error: (error) => {
          if (encoding === 'UTF-8') {
            // Пробуем Windows-1251
            tryParse('Windows-1251');
          } else {
            reject(new Error(`Ошибка чтения CSV файла: ${error.message}`));
          }
        },
      });
    };

    tryParse('UTF-8');
  });
}

/**
 * Парсит Excel файл (.xlsx, .xls)
 */
export async function parseExcelFile(file: File): Promise<ParsedFileData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });

        // Берем первый лист
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          reject(new Error('Excel файл не содержит листов'));
          return;
        }

        const worksheet = workbook.Sheets[firstSheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: null });

        if (jsonData.length === 0) {
          reject(new Error('Excel файл не содержит данных'));
          return;
        }

        // Получаем названия столбцов из первой строки
        const columns = Object.keys(jsonData[0] as ParsedRow);
        
        if (columns.length === 0) {
          reject(new Error('Excel файл не содержит столбцов'));
          return;
        }

        const rows = jsonData as ParsedRow[];
        // Берем первые 5 строк как примеры для контекстного анализа
        const sampleRows = rows.slice(0, 5);
        const mapping = await autoMapColumns(columns, sampleRows, false); // AI отключен

        resolve({
          columns,
          rows,
          mapping,
        });
      } catch (error: any) {
        reject(new Error(`Ошибка парсинга Excel файла: ${error.message}`));
      }
    };

    reader.onerror = () => {
      reject(new Error('Ошибка чтения Excel файла'));
    };

    reader.readAsArrayBuffer(file);
  });
}

/**
 * Парсит файл (автоматически определяет тип)
 */
export async function parseFile(file: File): Promise<ParsedFileData> {
  const fileName = file.name.toLowerCase();
  
  if (fileName.endsWith('.csv')) {
    return parseCSVFile(file);
  } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
    return parseExcelFile(file);
  } else {
    throw new Error('Неподдерживаемый формат файла. Поддерживаются CSV и Excel (.xlsx, .xls)');
  }
}

/**
 * Конвертирует распарсенные данные в формат для импорта точек доставки
 */
export interface ImportPointData {
  type: 'depot' | 'pickup' | 'delivery';
  address: string;
  coordinates: [number, number] | null;
  timeWindow: {
    start: string;
    end: string;
  };
  cargo: {
    weight: number;
    volume: number;
    type?: string;
  };
  priority: 'low' | 'medium' | 'high';
  notes?: string;
}

/**
 * Парсит сложное поле time_window, которое может содержать все данные в одной строке
 * Формат: "12:00,16:00,220,1.3,одежда,low,Магазин,2026-01-18 13:17:43.754385+00,2026-01-18 13:17:43.754385+00"
 */
function parseComplexTimeWindow(value: string): {
  timeStart?: string;
  timeEnd?: string;
  weight?: number;
  volume?: number;
  cargoType?: string;
  priority?: 'low' | 'medium' | 'high';
  notes?: string;
} {
  const parts = String(value).split(',').map(p => p.trim());
  const result: any = {};

  // Ищем время начала (формат HH:mm)
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (/^\d{1,2}:\d{2}$/.test(part) && !result.timeStart) {
      result.timeStart = part;
      continue;
    }
    if (/^\d{1,2}:\d{2}$/.test(part) && result.timeStart && !result.timeEnd) {
      result.timeEnd = part;
      continue;
    }
    
    // Ищем вес (число, обычно целое)
    if (/^\d+$/.test(part) && !result.weight && parseFloat(part) > 0 && parseFloat(part) < 10000) {
      result.weight = parseFloat(part);
      continue;
    }
    
    // Ищем объем (число с точкой)
    if (/^\d+\.?\d*$/.test(part) && !result.volume && parseFloat(part) > 0 && parseFloat(part) < 100) {
      result.volume = parseFloat(part);
      continue;
    }
    
    // Ищем приоритет
    if (['low', 'medium', 'high', 'низкий', 'средний', 'высокий'].includes(part.toLowerCase())) {
      result.priority = normalizePriority(part);
      continue;
    }
    
    // Остальное - тип груза или заметки (текст)
    if (part && !part.match(/^\d{4}-\d{2}-\d{2}/) && !result.cargoType && part.length < 50) {
      result.cargoType = part;
    } else if (part && !part.match(/^\d{4}-\d{2}-\d{2}/) && !result.notes) {
      result.notes = part;
    }
  }

  return result;
}

/**
 * Извлекает координаты из адреса, если они там есть
 * Формат: "Москва, координаты: 55.6981, 37.1324"
 */
function extractCoordinatesFromAddress(address: string): [number, number] | null {
  // Ищем паттерн "координаты: lat, lng" или "[lat, lng]"
  const coordPattern1 = /координаты?[:\s]+(-?\d+\.?\d*)[,\s]+(-?\d+\.?\d*)/i;
  const coordPattern2 = /\[(-?\d+\.?\d*)[,\s]+(-?\d+\.?\d*)\]/;
  
  let match = address.match(coordPattern1) || address.match(coordPattern2);
  if (match) {
    const lat = parseFloat(match[1].replace(',', '.'));
    const lng = parseFloat(match[2].replace(',', '.'));
    if (!isNaN(lat) && !isNaN(lng)) {
      return [lat, lng];
    }
  }
  
  return null;
}

export function convertRowToPoint(
  row: ParsedRow,
  mapping: ColumnMapping,
  defaultTimeStart: string = '09:00',
  defaultTimeEnd: string = '18:00'
): ImportPointData | null {
  const point: Partial<ImportPointData> = {
    type: 'delivery',
    address: '',
    coordinates: null,
    timeWindow: {
      start: defaultTimeStart,
      end: defaultTimeEnd,
    },
    cargo: {
      weight: 0,
      volume: 0,
    },
    priority: 'medium',
  };

  // Обрабатываем маппинг
  for (const [csvColumn, field] of Object.entries(mapping)) {
    if (!field) continue;

    const value = row[csvColumn];
    if (value === null || value === undefined || value === '') continue;

    switch (field) {
      case 'type':
        point.type = normalizeType(String(value));
        break;

      case 'address':
        const addressStr = String(value).trim();
        point.address = addressStr;
        
        // Пытаемся извлечь координаты из адреса
        const coordsFromAddress = extractCoordinatesFromAddress(addressStr);
        if (coordsFromAddress && !point.coordinates) {
          point.coordinates = coordsFromAddress;
        }
        break;

      case 'coordinates_lat':
      case 'coordinates_lng':
        // Координаты обрабатываются отдельно
        break;

      case 'time_window_start':
        const startTime = parseTime(value);
        if (startTime) {
          point.timeWindow!.start = startTime;
        }
        break;

      case 'time_window_end':
        const endTime = parseTime(value);
        if (endTime) {
          point.timeWindow!.end = endTime;
        }
        break;

      case 'cargo_weight':
        const weight = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
        if (!isNaN(weight)) {
          point.cargo!.weight = weight;
        }
        break;

      case 'cargo_volume':
        const volume = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
        if (!isNaN(volume)) {
          point.cargo!.volume = volume;
        }
        break;

      case 'cargo_type':
        point.cargo!.type = String(value).trim();
        break;

      case 'priority':
        point.priority = normalizePriority(String(value));
        break;

      case 'notes':
        point.notes = String(value).trim();
        break;
    }
  }

  // Обрабатываем сложные поля (например, time_window со всеми данными)
  for (const [csvColumn, value] of Object.entries(row)) {
    if (!value || mapping[csvColumn]) continue; // Пропускаем уже обработанные
    
    const valueStr = String(value);
    // Если поле содержит много данных через запятую, пытаемся распарсить как time_window
    if (valueStr.includes(',') && valueStr.split(',').length >= 3) {
      const parsed = parseComplexTimeWindow(valueStr);
      if (parsed.timeStart) point.timeWindow!.start = parsed.timeStart;
      if (parsed.timeEnd) point.timeWindow!.end = parsed.timeEnd;
      if (parsed.weight !== undefined) point.cargo!.weight = parsed.weight;
      if (parsed.volume !== undefined) point.cargo!.volume = parsed.volume;
      if (parsed.cargoType) point.cargo!.type = parsed.cargoType;
      if (parsed.priority) point.priority = parsed.priority;
      if (parsed.notes) point.notes = parsed.notes;
    }
  }

  // Обрабатываем координаты
  let latValue: string | number | null = null;
  let lngValue: string | number | null = null;
  let coordinatesStr: string | null = null;

  for (const [csvColumn, field] of Object.entries(mapping)) {
    if (field === 'coordinates_lat') {
      latValue = row[csvColumn];
    } else if (field === 'coordinates_lng') {
      lngValue = row[csvColumn];
    }
  }

  // Также проверяем, есть ли столбец coordinates (без маппинга)
  for (const [csvColumn, value] of Object.entries(row)) {
    if (csvColumn.toLowerCase().includes('coord') && !mapping[csvColumn] && value) {
      coordinatesStr = String(value);
    }
  }

  // Парсим координаты из строки формата "[55.761,37.604]"
  if (coordinatesStr && !point.coordinates) {
    const coordMatch = coordinatesStr.match(/\[(-?\d+\.?\d*)[,\s]+(-?\d+\.?\d*)\]/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1].replace(',', '.'));
      const lng = parseFloat(coordMatch[2].replace(',', '.'));
      if (!isNaN(lat) && !isNaN(lng)) {
        point.coordinates = [lat, lng];
      }
    }
  }

  // Парсим координаты из отдельных столбцов lat/lng
  if (latValue !== null && lngValue !== null && !point.coordinates) {
    const coords = parseCoordinates(latValue, lngValue);
    if (coords) {
      point.coordinates = coords;
    }
  }

  // Проверяем обязательные поля
  if (!point.address || point.address === '') {
    return null; // Пропускаем строки без адреса
  }

  return point as ImportPointData;
}

