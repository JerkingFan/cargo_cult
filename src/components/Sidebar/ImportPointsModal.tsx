import { useState, useCallback } from 'react';
import { Upload, FileText, CheckCircle2, AlertCircle, Loader2, X, ChevronDown, ChevronUp } from 'lucide-react';
import { Modal } from '../UI/Modal';
import { Button } from '../UI/Button';
import { Select } from '../UI/Select';
import { parseFile, convertRowToPoint, ParsedFileData, ImportPointData } from '@/utils/fileParser';
import { ColumnMapping, DeliveryPointField } from '@/utils/columnMapper';
import { geocodeAddress } from '@/utils/geocoding';
import { useToast } from '@/contexts/ToastContext';

interface ImportPointsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (points: ImportPointData[]) => Promise<void>;
}

const fieldLabels: Record<DeliveryPointField, string> = {
  type: 'Тип точки',
  address: 'Адрес',
  coordinates_lat: 'Широта',
  coordinates_lng: 'Долгота',
  time_window_start: 'Время начала',
  time_window_end: 'Время конца',
  cargo_weight: 'Вес груза',
  cargo_volume: 'Объем груза',
  cargo_type: 'Тип груза',
  priority: 'Приоритет',
  notes: 'Примечания',
};

export function ImportPointsModal({ isOpen, onClose, onImport }: ImportPointsModalProps) {
  const { showSuccess, showError } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<ParsedFileData | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [previewRows, setPreviewRows] = useState<number>(5);
  const [errors, setErrors] = useState<string[]>([]);

  const handleFileSelect = useCallback(async (selectedFile: File) => {
    setFile(selectedFile);
    setParsedData(null);
    setMapping({});
    setErrors([]);
    setIsParsing(true);

    try {
      const data = await parseFile(selectedFile);
      setParsedData(data);
      setMapping(data.mapping);
    } catch (error: any) {
      showError(error.message || 'Ошибка при парсинге файла');
      setErrors([error.message || 'Ошибка при парсинге файла']);
    } finally {
      setIsParsing(false);
    }
  }, [showError]);

  const handleFileDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) {
      handleFileSelect(droppedFile);
    }
  }, [handleFileSelect]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      handleFileSelect(selectedFile);
    }
  }, [handleFileSelect]);

  const handleMappingChange = (csvColumn: string, field: DeliveryPointField | null) => {
    setMapping((prev) => ({
      ...prev,
      [csvColumn]: field,
    }));
  };

  const handleImport = async () => {
    if (!parsedData) return;

    setIsImporting(true);
    setErrors([]);

    try {
      const importPoints: ImportPointData[] = [];
      const importErrors: string[] = [];

      for (let i = 0; i < parsedData.rows.length; i++) {
        const row = parsedData.rows[i];
        const point = convertRowToPoint(row, mapping);

        if (!point) {
          importErrors.push(`Строка ${i + 2}: отсутствует адрес`);
          continue;
        }

        // Если нет координат, пытаемся геокодировать адрес
        if (!point.coordinates) {
          try {
            point.coordinates = await geocodeAddress(point.address);
          } catch (error) {
            importErrors.push(`Строка ${i + 2}: не удалось определить координаты для адреса "${point.address}"`);
            // Продолжаем без координат - они будут определены позже
          }
        }

        importPoints.push(point);
      }

      if (importPoints.length === 0) {
        showError('Не удалось импортировать ни одной точки. Проверьте маппинг столбцов.');
        setErrors(importErrors);
        return;
      }

      await onImport(importPoints);
      showSuccess(`Успешно импортировано ${importPoints.length} точек${importErrors.length > 0 ? ` (${importErrors.length} ошибок)` : ''}`);
      
      // Сброс состояния
      setFile(null);
      setParsedData(null);
      setMapping({});
      setErrors([]);
      onClose();
    } catch (error: any) {
      showError(error.message || 'Ошибка при импорте точек');
      setErrors([error.message || 'Ошибка при импорте точек']);
    } finally {
      setIsImporting(false);
    }
  };

  const availableFields: (DeliveryPointField | null)[] = [
    null,
    'type',
    'address',
    'coordinates_lat',
    'coordinates_lng',
    'time_window_start',
    'time_window_end',
    'cargo_weight',
    'cargo_volume',
    'cargo_type',
    'priority',
    'notes',
  ];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Импорт точек доставки" size="xl">
      <div className="space-y-6">
        {/* Загрузка файла */}
        <div>
          <label className="block text-sm font-medium text-yandex-text mb-2">
            Выберите файл (CSV или Excel)
          </label>
          {!file ? (
            <div
              onDrop={handleFileDrop}
              onDragOver={(e) => e.preventDefault()}
              className="border-2 border-dashed border-yandex-grayBorder rounded-xl p-8 text-center hover:border-yandex-blue transition-colors cursor-pointer bg-yandex-grayLight"
            >
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileInput}
                className="hidden"
                id="file-input"
              />
              <label htmlFor="file-input" className="cursor-pointer">
                <Upload className="w-12 h-12 text-yandex-blue mx-auto mb-4" />
                <p className="text-yandex-text font-medium mb-2">
                  Перетащите файл сюда или нажмите для выбора
                </p>
                <p className="text-sm text-yandex-textSecondary">
                  Поддерживаются форматы: CSV, Excel (.xlsx, .xls)
                </p>
              </label>
            </div>
          ) : (
            <div className="flex items-center justify-between p-4 bg-yandex-grayLight rounded-xl border-2 border-yandex-grayBorder">
              <div className="flex items-center gap-3">
                <FileText className="w-8 h-8 text-yandex-blue" />
                <div>
                  <p className="font-medium text-yandex-text">{file.name}</p>
                  <p className="text-sm text-yandex-textSecondary">
                    {(file.size / 1024).toFixed(2)} KB
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setFile(null);
                  setParsedData(null);
                  setMapping({});
                  setErrors([]);
                }}
                className="p-2 hover:bg-yandex-gray rounded-xl transition-colors"
              >
                <X className="w-5 h-5 text-yandex-textSecondary" />
              </button>
            </div>
          )}
        </div>

        {/* Индикатор парсинга */}
        {isParsing && (
          <div className="flex flex-col items-center justify-center p-8 space-y-4">
            <Loader2 className="w-8 h-8 text-yandex-blue animate-spin" />
            <div className="text-center">
              <p className="text-yandex-text font-medium">Парсинг файла...</p>
              <p className="text-sm text-yandex-textSecondary mt-2">
                Анализ столбцов и определение соответствий
              </p>
            </div>
          </div>
        )}

        {/* Маппинг столбцов */}
        {parsedData && !isParsing && (
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-yandex-text mb-2">
                Соответствие столбцов
              </h3>
              <p className="text-sm text-yandex-textSecondary mb-4">
                Определите, какое поле базы данных соответствует каждому столбцу из файла.
                Система автоматически определила соответствия, но вы можете изменить их вручную.
              </p>
              
              {/* Таблица соответствий */}
              <div className="border-2 border-yandex-grayBorder rounded-xl overflow-hidden">
                <div className="bg-yandex-grayLight px-4 py-3 border-b-2 border-yandex-grayBorder">
                  <div className="grid grid-cols-12 gap-4 text-sm font-semibold text-yandex-text">
                    <div className="col-span-5">Столбец в файле</div>
                    <div className="col-span-1 text-center">→</div>
                    <div className="col-span-6">Поле в базе данных</div>
                  </div>
                </div>
                <div className="max-h-96 overflow-y-auto">
                  {parsedData.columns.map((column, idx) => (
                    <div 
                      key={column} 
                      className={`px-4 py-3 border-b border-yandex-grayBorder hover:bg-yandex-grayLight transition-colors ${
                        !mapping[column] ? 'bg-yellow-50' : ''
                      }`}
                    >
                      <div className="grid grid-cols-12 gap-4 items-center">
                        {/* Название столбца в файле */}
                        <div className="col-span-5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-yandex-textSecondary bg-yandex-gray px-2 py-0.5 rounded">
                              {idx + 1}
                            </span>
                            <p className="font-medium text-yandex-text truncate" title={column}>
                              {column}
                            </p>
                          </div>
                          {/* Пример значения */}
                          {parsedData.rows.length > 0 && parsedData.rows[0][column] && (
                            <p className="text-xs text-yandex-textSecondary mt-1 truncate" title={String(parsedData.rows[0][column])}>
                              Пример: {String(parsedData.rows[0][column]).substring(0, 30)}
                              {String(parsedData.rows[0][column]).length > 30 ? '...' : ''}
                            </p>
                          )}
                        </div>
                        
                        {/* Стрелка */}
                        <div className="col-span-1 text-center">
                          <span className="text-yandex-textSecondary text-lg">→</span>
                        </div>
                        
                        {/* Выбор поля */}
                        <div className="col-span-6">
                          <Select
                            value={mapping[column] || ''}
                            onChange={(e) => {
                              const value = e.target.value;
                              handleMappingChange(column, value ? (value as DeliveryPointField) : null);
                            }}
                            className="w-full"
                            options={[
                              { value: '', label: '❌ Не использовать' },
                              ...availableFields.filter(f => f !== null).map((field) => ({
                                value: field!,
                                label: fieldLabels[field!],
                              })),
                            ]}
                          />
                          {!mapping[column] && (
                            <p className="text-xs text-yellow-600 mt-1">
                              ⚠️ Столбец не сопоставлен
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Статистика маппинга */}
              <div className="mt-4 p-3 bg-yandex-grayLight rounded-xl border border-yandex-grayBorder">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-yandex-textSecondary">
                    Сопоставлено столбцов:
                  </span>
                  <span className="font-semibold text-yandex-text">
                    {Object.values(mapping).filter(f => f !== null).length} / {parsedData.columns.length}
                  </span>
                </div>
                {Object.values(mapping).filter(f => f !== null).length < parsedData.columns.length && (
                  <p className="text-xs text-yellow-600 mt-2">
                    💡 Некоторые столбцы не сопоставлены. Вы можете указать соответствие вручную или оставить их неиспользованными.
                  </p>
                )}
              </div>
            </div>

            {/* Превью данных */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-yandex-text">
                  Превью данных ({parsedData.rows.length} строк)
                </h3>
                <button
                  onClick={() => setPreviewRows(previewRows === 5 ? parsedData.rows.length : 5)}
                  className="flex items-center gap-2 text-sm text-yandex-blue hover:text-yandex-blueHover"
                >
                  {previewRows === 5 ? (
                    <>
                      Показать все <ChevronDown className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      Свернуть <ChevronUp className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
              <div className="overflow-x-auto border-2 border-yandex-grayBorder rounded-xl">
                <table className="w-full text-sm">
                  <thead className="bg-yandex-grayLight">
                    <tr>
                      {parsedData.columns.map((column) => (
                        <th key={column} className="px-4 py-2 text-left font-medium text-yandex-text border-b-2 border-yandex-grayBorder">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {parsedData.rows.slice(0, previewRows).map((row, idx) => (
                      <tr key={idx} className="border-b border-yandex-grayBorder hover:bg-yandex-grayLight">
                        {parsedData.columns.map((column) => (
                          <td key={column} className="px-4 py-2 text-yandex-textSecondary">
                            {row[column] !== null && row[column] !== undefined ? String(row[column]) : '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Ошибки */}
            {errors.length > 0 && (
              <div className="p-4 bg-red-50 border-2 border-red-200 rounded-xl">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-medium text-red-800 mb-2">Ошибки при импорте:</p>
                    <ul className="list-disc list-inside text-sm text-red-700 space-y-1">
                      {errors.map((error, idx) => (
                        <li key={idx}>{error}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* Кнопки действий */}
            <div className="flex items-center justify-end gap-4 pt-4 border-t-2 border-yandex-grayBorder">
              <Button
                variant="secondary"
                onClick={onClose}
                disabled={isImporting}
              >
                Отмена
              </Button>
              <Button
                onClick={handleImport}
                disabled={isImporting || parsedData.rows.length === 0}
                className="bg-gradient-blue hover:bg-gradient-blue-light"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Импорт...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    Импортировать ({parsedData.rows.length} точек)
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

