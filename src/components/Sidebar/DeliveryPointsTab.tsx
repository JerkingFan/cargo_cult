import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Plus, Trash2, Download, Upload, Edit, MapPin, Clock, Weight, Info } from 'lucide-react';
import clsx from 'clsx';
import { useAppStore } from '@/stores/useAppStore';
import { DeliveryPoint, PointType, Priority } from '@/types';
import { Button } from '../UI/Button';
import { Input } from '../UI/Input';
import { Select } from '../UI/Select';
import { Modal } from '../UI/Modal';
import { Tooltip } from '../UI/Tooltip';
import { geocodeAddress } from '@/utils/geocoding';
import { validateAddress, validateTimeWindow, validateWeight, validateVolume } from '@/utils/validation';
import { ImportPointsModal } from './ImportPointsModal';
import { createDeliveryPointsBatch } from '@/services/deliveryPoints.service';
import { ImportPointData } from '@/utils/fileParser';

interface PointFormData {
  address: string;
  type: PointType;
  timeStart: string;
  timeEnd: string;
  weight: number;
  volume: number;
  priority: Priority;
  notes: string;
}

const typeOptions = [
  { value: 'depot', label: 'База' },
  { value: 'pickup', label: 'Забор груза' },
  { value: 'delivery', label: 'Доставка' },
];

const priorityOptions = [
  { value: 'low', label: 'Низкий' },
  { value: 'medium', label: 'Средний' },
  { value: 'high', label: 'Высокий' },
];

export function DeliveryPointsTab() {
  const points = useAppStore((state) => state.points);
  const selectedPointId = useAppStore((state) => state.selectedPointId);
  const addPoint = useAppStore((state) => state.addPoint);
  const updatePoint = useAppStore((state) => state.updatePoint);
  const deletePoint = useAppStore((state) => state.deletePoint);
  const deletePoints = useAppStore((state) => state.deletePoints);
  const setSelectedPoint = useAppStore((state) => state.setSelectedPoint);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingPoint, setEditingPoint] = useState<DeliveryPoint | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const loadData = useAppStore((state) => state.loadData);

  const { register, handleSubmit, formState: { errors }, reset, setValue } = useForm<PointFormData>({
    defaultValues: {
      address: '',
      type: 'delivery',
      timeStart: '09:00',
      timeEnd: '18:00',
      weight: 0,
      volume: 0,
      priority: 'medium',
      notes: '',
    },
  });

  const onSubmit = async (data: PointFormData) => {
    if (!validateAddress(data.address)) {
      return;
    }
    if (!validateTimeWindow(data.timeStart, data.timeEnd)) {
      return;
    }
    if (!validateWeight(data.weight) || !validateVolume(data.volume)) {
      return;
    }

    setIsGeocoding(true);
    try {
      const coordinates = await geocodeAddress(data.address);

      const pointData = {
        type: data.type,
        address: data.address,
        coordinates,
        timeWindow: {
          start: data.timeStart,
          end: data.timeEnd,
        },
        cargo: {
          weight: data.weight,
          volume: data.volume,
        },
        priority: data.priority,
        notes: data.notes || undefined,
      };

      try {
        if (editingPoint) {
          await updatePoint(editingPoint.id, pointData);
        } else {
          await addPoint(pointData);
        }

        reset();
        setIsModalOpen(false);
        setEditingPoint(null);
      } catch (error) {
        console.error('Ошибка сохранения точки:', error);
        // Ошибка уже обработана в store
      }
    } catch (error) {
      console.error('Ошибка геокодирования:', error);
    } finally {
      setIsGeocoding(false);
    }
  };

  // Слушаем событие для открытия модального окна извне
  useEffect(() => {
    const handleOpenModal = () => {
      reset();
      setEditingPoint(null);
      setIsModalOpen(true);
      (window as any).__openAddPointModal = false;
    };
    window.addEventListener('openAddPointModal', handleOpenModal);
    return () => window.removeEventListener('openAddPointModal', handleOpenModal);
  }, [reset]);

  const handleEdit = (point: DeliveryPoint) => {
    setEditingPoint(point);
    setValue('address', point.address);
    setValue('type', point.type);
    setValue('timeStart', point.timeWindow.start);
    setValue('timeEnd', point.timeWindow.end);
    setValue('weight', point.cargo.weight);
    setValue('volume', point.cargo.volume);
    setValue('priority', point.priority);
    setValue('notes', point.notes || '');
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Удалить эту точку?')) {
      try {
        await deletePoint(id);
      } catch (error) {
        console.error('Ошибка удаления точки:', error);
      }
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    if (confirm(`Удалить ${selectedIds.length} выбранных точек?`)) {
      try {
        await deletePoints(selectedIds);
        setSelectedIds([]);
      } catch (error) {
        console.error('Ошибка удаления точек:', error);
      }
    }
  };

  const handleExport = () => {
    const csv = [
      ['ID', 'Тип', 'Адрес', 'Время начала', 'Время конца', 'Вес (кг)', 'Объем (м³)', 'Приоритет'].join(','),
      ...points.map(p => [
        p.id,
        p.type,
        `"${p.address}"`,
        p.timeWindow.start,
        p.timeWindow.end,
        p.cargo.weight,
        p.cargo.volume,
        p.priority,
      ].join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `points_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  const handleImport = async (importPoints: ImportPointData[]) => {
    try {
      // Конвертируем ImportPointData в формат DeliveryPoint
      // Если координаты не указаны, пытаемся геокодировать адрес
      const pointsToImport: Omit<DeliveryPoint, 'id'>[] = await Promise.all(
        importPoints.map(async (point) => {
          let coordinates = point.coordinates;
          
          // Если координаты не указаны, пытаемся геокодировать адрес
          if (!coordinates) {
            try {
              coordinates = await geocodeAddress(point.address);
            } catch (error) {
              console.warn(`Не удалось геокодировать адрес "${point.address}":`, error);
              // Используем дефолтные координаты Москвы
              coordinates = [55.7558, 37.6176];
            }
          }

          return {
            type: point.type,
            address: point.address,
            coordinates,
            timeWindow: point.timeWindow,
            cargo: point.cargo,
            priority: point.priority,
            notes: point.notes,
          };
        })
      );

      // Импортируем в базу данных
      await createDeliveryPointsBatch(pointsToImport);

      // Перезагружаем данные из БД
      await loadData();
    } catch (error: any) {
      console.error('Ошибка импорта точек:', error);
      throw error;
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const typeLabel = (type: PointType) => {
    return typeOptions.find(o => o.value === type)?.label || type;
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-yandex-text mb-1">Точки доставки</h2>
          <p className="text-sm text-yandex-text font-medium">{points.length} {points.length === 1 ? 'точка' : points.length < 5 ? 'точки' : 'точек'}</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="md"
            onClick={handleExport}
            tooltip="Скачать все точки доставки в файл CSV"
            className="text-yandex-textSecondary hover:text-yandex-text"
          >
            <Download className="w-5 h-5" />
            <span className="ml-2 hidden sm:inline">Экспорт</span>
          </Button>
          <Button
            variant="ghost"
            size="md"
            onClick={() => setIsImportModalOpen(true)}
            tooltip="Загрузить точки из файла CSV или Excel"
            className="text-yandex-textSecondary hover:text-yandex-text"
          >
            <Upload className="w-5 h-5" />
            <span className="ml-2 hidden sm:inline">Импорт</span>
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              reset();
              setEditingPoint(null);
              setIsModalOpen(true);
            }}
            tooltip="Добавить новую точку доставки на карту"
            className="bg-yandex-blue hover:bg-yandex-blueHover text-white"
          >
            <Plus className="w-5 h-5 mr-2" />
            Добавить точку
          </Button>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg flex items-center justify-between shadow-yandex">
          <span className="text-base font-medium text-blue-900">
            Выбрано: {selectedIds.length} {selectedIds.length === 1 ? 'точка' : 'точек'}
          </span>
          <Button
            variant="danger"
            size="md"
            onClick={handleDeleteSelected}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            <Trash2 className="w-5 h-5 mr-2" />
            Удалить выбранные
          </Button>
        </div>
      )}

      <div className="space-y-3">
        {points.map((point) => (
          <div
            key={point.id}
            className={clsx(
              'p-5 border-2 rounded-xl cursor-pointer transition-all duration-300 bg-white shadow-premium hover:shadow-premium-hover group',
              'transform hover:scale-[1.02] hover:-translate-y-1',
              {
                'border-yandex-blue bg-gradient-to-br from-blue-50 to-white shadow-premium-hover ring-2 ring-yandex-blue ring-opacity-30': selectedPointId === point.id,
                'border-yandex-grayBorder hover:border-yandex-blue hover:ring-2 hover:ring-yandex-blue hover:ring-opacity-20': selectedPointId !== point.id,
              }
            )}
            onClick={() => setSelectedPoint(point.id)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(point.id)}
                  onChange={(e) => {
                    e.stopPropagation();
                    toggleSelect(point.id);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="mt-1 w-5 h-5 rounded border-yandex-grayBorder text-yandex-blue focus:ring-yandex-blue"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className="text-xs font-medium text-yandex-textSecondary bg-yandex-grayLight px-2 py-1 rounded">
                      {typeLabel(point.type)}
                    </span>
                    <span className={`text-xs font-medium px-2 py-1 rounded ${
                      point.priority === 'high' ? 'bg-red-100 text-red-700' :
                      point.priority === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {priorityOptions.find(o => o.value === point.priority)?.label}
                    </span>
                  </div>
                  <p className="text-base font-medium text-yandex-text mb-2 leading-snug flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-yandex-blue flex-shrink-0 mt-0.5" />
                    <span>{point.address}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-sm text-yandex-textSecondary">
                    <span className="flex items-center gap-1.5 bg-yandex-grayLight px-2 py-1 rounded">
                      <Clock className="w-3.5 h-3.5" />
                      <span className="font-medium">{point.timeWindow.start} - {point.timeWindow.end}</span>
                    </span>
                    {point.cargo.weight > 0 && (
                      <span className="flex items-center gap-1.5 bg-yandex-grayLight px-2 py-1 rounded">
                        <Weight className="w-3.5 h-3.5" />
                        <span>{point.cargo.weight} кг, {point.cargo.volume} м³</span>
                      </span>
                    )}
                  </div>
                  {selectedPointId === point.id && (
                    <div className="mt-2 text-xs text-yandex-blue font-medium flex items-center gap-1">
                      <Info className="w-3.5 h-3.5" />
                      Точка выбрана - кликните на карте, чтобы увидеть её расположение
                    </div>
                  )}
                </div>
              </div>
              <div className="flex gap-1 flex-shrink-0">
                <Tooltip content="Редактировать эту точку">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEdit(point);
                    }}
                    className="p-2.5 hover:bg-yandex-grayLight rounded-lg transition-colors text-yandex-textSecondary hover:text-yandex-text border border-transparent hover:border-yandex-grayBorder"
                  >
                    <Edit className="w-5 h-5" />
                  </button>
                </Tooltip>
                <Tooltip content="Удалить эту точку">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(point.id);
                    }}
                    className="p-2.5 hover:bg-red-50 rounded-lg transition-colors text-red-600 hover:text-red-700 border border-transparent hover:border-red-200"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </Tooltip>
              </div>
            </div>
          </div>
        ))}

        {points.length === 0 && (
          <div className="text-center py-16 bg-yandex-grayLight rounded-lg border-2 border-dashed border-yandex-grayBorder">
            <div className="max-w-md mx-auto">
              <div className="w-20 h-20 bg-yandex-blue/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <MapPin className="w-10 h-10 text-yandex-blue" />
              </div>
              <h3 className="text-xl font-semibold text-yandex-text mb-2">Начните с добавления точек доставки</h3>
              <p className="text-base text-yandex-textSecondary mb-6">
                Добавьте точки на карте или используйте кнопку ниже
              </p>
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  reset();
                  setEditingPoint(null);
                  setIsModalOpen(true);
                }}
                className="bg-yandex-blue hover:bg-yandex-blueHover text-white"
              >
                <Plus className="w-6 h-6 mr-2" />
                Добавить первую точку
              </Button>
              <div className="mt-6 pt-6 border-t border-yandex-grayBorder">
                <div className="flex items-start gap-3 text-left text-sm text-yandex-textSecondary">
                  <Info className="w-5 h-5 text-yandex-blue flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-yandex-text mb-1">Совет:</p>
                    <p>Вы также можете кликнуть на карту, чтобы добавить точку в выбранном месте</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingPoint(null);
          reset();
        }}
        title={editingPoint ? 'Редактировать точку' : 'Добавить точку'}
        size="lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <Input
              label="Адрес доставки"
              {...register('address', { required: 'Адрес обязателен' })}
              error={errors.address?.message}
              placeholder="Например: Москва, ул. Ленина, д. 10"
            />
            <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              Укажите полный адрес или кликните на карте для автоматического определения
            </p>
          </div>

          <div>
            <Select
              label="Тип точки"
              options={typeOptions}
              {...register('type', { required: true })}
            />
            <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              База - начальная точка маршрута, Доставка - точка доставки груза
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-yandex-text mb-2 flex items-center gap-2">
              <Clock className="w-4 h-4 text-yandex-textSecondary" />
              Временное окно доставки
            </label>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Время начала"
                type="time"
                {...register('timeStart', { required: true })}
                error={errors.timeStart?.message}
              />
              <Input
                label="Время окончания"
                type="time"
                {...register('timeEnd', { required: true })}
                error={errors.timeEnd?.message}
              />
            </div>
            <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              В какое время можно доставить груз в эту точку
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-yandex-text mb-2 flex items-center gap-2">
              <Weight className="w-4 h-4 text-yandex-textSecondary" />
              Параметры груза
            </label>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Вес (кг)"
                type="number"
                step="0.1"
                {...register('weight', { 
                  required: true, 
                  valueAsNumber: true,
                  min: { value: 0, message: 'Вес не может быть отрицательным' }
                })}
                error={errors.weight?.message}
                placeholder="0"
              />
              <Input
                label="Объем (м³)"
                type="number"
                step="0.1"
                {...register('volume', { 
                  required: true, 
                  valueAsNumber: true,
                  min: { value: 0, message: 'Объем не может быть отрицательным' }
                })}
                error={errors.volume?.message}
                placeholder="0"
              />
            </div>
            <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              Укажите вес и объем груза для правильного подбора транспорта
            </p>
          </div>

          <div>
            <Select
              label="Приоритет доставки"
              options={priorityOptions}
              {...register('priority', { required: true })}
            />
            <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              Высокий приоритет - доставить в первую очередь
            </p>
          </div>

          <Input
            label="Комментарий (необязательно)"
            {...register('notes')}
            placeholder="Например: Вход со двора, код домофона 1234"
          />

          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsModalOpen(false);
                setEditingPoint(null);
                reset();
              }}
            >
              Отмена
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isGeocoding}
            >
              {editingPoint ? 'Сохранить' : 'Добавить'}
            </Button>
          </div>
        </form>
      </Modal>

      <ImportPointsModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImport}
      />
    </div>
  );
}

