import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Plus, Trash2, Power, PowerOff, Truck, Info } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { Vehicle, VehicleType } from '@/types';
import { Button } from '../UI/Button';
import { Input } from '../UI/Input';
import { Select } from '../UI/Select';
import { Modal } from '../UI/Modal';
import { Tooltip } from '../UI/Tooltip';
import clsx from 'clsx';

interface VehicleFormData {
  name: string;
  type: VehicleType;
  capacity: number;
  volume: number;
  fuelConsumption: number;
  costPerHour: number;
  driver: string;
  isActive: boolean;
}

const typeOptions = [
  { value: 'car', label: 'Легковая' },
  { value: 'van', label: 'Фургон' },
  { value: 'truck', label: 'Грузовик' },
];

const typeLabels: Record<VehicleType, string> = {
  car: 'Легковая',
  van: 'Фургон',
  truck: 'Грузовик',
};

export function VehiclesTab() {
  const vehicles = useAppStore((state) => state.vehicles);
  const addVehicle = useAppStore((state) => state.addVehicle);
  const updateVehicle = useAppStore((state) => state.updateVehicle);
  const deleteVehicle = useAppStore((state) => state.deleteVehicle);
  const toggleVehicleActive = useAppStore((state) => state.toggleVehicleActive);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  const { register, handleSubmit, formState: { errors }, reset, setValue } = useForm<VehicleFormData>({
    defaultValues: {
      name: '',
      type: 'van',
      capacity: 1500,
      volume: 12,
      fuelConsumption: 12,
      costPerHour: 500,
      driver: '',
      isActive: true,
    },
  });

  const onSubmit = async (data: VehicleFormData) => {
    const vehicleData = {
      name: data.name,
      type: data.type,
      capacity: data.capacity,
      volume: data.volume,
      fuelConsumption: data.fuelConsumption,
      costPerHour: data.costPerHour,
      driver: data.driver || undefined,
      isActive: data.isActive,
    };

    try {
      if (editingVehicle) {
        await updateVehicle(editingVehicle.id, vehicleData);
      } else {
        await addVehicle(vehicleData);
      }

      reset();
      setIsModalOpen(false);
      setEditingVehicle(null);
    } catch (error) {
      console.error('Ошибка сохранения ТС:', error);
    }
  };

  const handleEdit = (vehicle: Vehicle) => {
    setEditingVehicle(vehicle);
    setValue('name', vehicle.name);
    setValue('type', vehicle.type);
    setValue('capacity', vehicle.capacity);
    setValue('volume', vehicle.volume);
    setValue('fuelConsumption', vehicle.fuelConsumption);
    setValue('costPerHour', vehicle.costPerHour);
    setValue('driver', vehicle.driver || '');
    setValue('isActive', vehicle.isActive);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Удалить это транспортное средство?')) {
      try {
        await deleteVehicle(id);
      } catch (error) {
        console.error('Ошибка удаления ТС:', error);
      }
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-yandex-text mb-1">Транспорт</h2>
          <p className="text-sm text-yandex-textSecondary">{vehicles.length} {vehicles.length === 1 ? 'машина' : vehicles.length < 5 ? 'машины' : 'машин'}</p>
        </div>
        <Button
          variant="primary"
          size="md"
          onClick={() => {
            reset();
            setEditingVehicle(null);
            setIsModalOpen(true);
          }}
          tooltip="Добавить новое транспортное средство для доставки"
          className="bg-yandex-blue hover:bg-yandex-blueHover text-white"
        >
          <Plus className="w-5 h-5 mr-2" />
          Добавить ТС
        </Button>
      </div>

      <div className="space-y-3">
        {vehicles.map((vehicle) => (
              <div
                key={vehicle.id}
                className={clsx(
                  'p-5 border-2 rounded-xl bg-white shadow-premium hover:shadow-premium-hover transition-all duration-300',
                  'transform hover:scale-[1.02] hover:-translate-y-1',
                  {
                    'border-yandex-grayBorder hover:border-yandex-blue hover:ring-2 hover:ring-yandex-blue hover:ring-opacity-20': vehicle.isActive,
                    'border-yandex-grayBorder opacity-60 bg-yandex-grayLight': !vehicle.isActive,
                  }
                )}
              >
            <div className="flex items-start justify-between mb-3">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <h3 className="text-base font-semibold text-yandex-text">{vehicle.name}</h3>
                  <span className="text-xs font-medium px-2 py-1 bg-blue-100 text-blue-700 rounded">
                    {typeLabels[vehicle.type]}
                  </span>
                  <Tooltip content={vehicle.isActive ? 'ТС активно - участвует в расчетах' : 'ТС неактивно - не участвует в расчетах'}>
                    <button
                      onClick={async () => {
                        try {
                          await toggleVehicleActive(vehicle.id);
                        } catch (error) {
                          console.error('Ошибка изменения статуса ТС:', error);
                        }
                      }}
                      className="ml-auto p-1.5 hover:bg-yandex-grayLight rounded-lg transition-colors border border-transparent hover:border-yandex-grayBorder"
                    >
                      {vehicle.isActive ? (
                        <Power className="w-5 h-5 text-green-600" />
                      ) : (
                        <PowerOff className="w-5 h-5 text-yandex-textSecondary" />
                      )}
                    </button>
                  </Tooltip>
                </div>
                {vehicle.driver && (
                  <p className="text-sm text-yandex-textSecondary mb-2">Водитель: <span className="font-medium text-yandex-text">{vehicle.driver}</span></p>
                )}
              </div>
              <div className="flex gap-1 ml-2 flex-shrink-0">
                <Tooltip content="Редактировать параметры ТС">
                  <button
                    onClick={() => handleEdit(vehicle)}
                    className="p-2.5 hover:bg-yandex-grayLight rounded-lg transition-colors text-yandex-textSecondary hover:text-yandex-text border border-transparent hover:border-yandex-grayBorder"
                  >
                    Редактировать
                  </button>
                </Tooltip>
                <Tooltip content="Удалить это ТС">
                  <button
                    onClick={() => handleDelete(vehicle.id)}
                    className="p-2.5 hover:bg-red-50 rounded-lg transition-colors text-red-600 hover:text-red-700 border border-transparent hover:border-red-200"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </Tooltip>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm pt-3 border-t border-yandex-grayBorder">
              <div>
                <span className="text-yandex-textSecondary">Грузоподъемность:</span>
                <span className="ml-2 font-medium text-yandex-text">{vehicle.capacity} кг</span>
              </div>
              <div>
                <span className="text-yandex-textSecondary">Объем:</span>
                <span className="ml-2 font-medium text-yandex-text">{vehicle.volume} м³</span>
              </div>
              <div>
                <span className="text-yandex-textSecondary">Расход:</span>
                <span className="ml-2 font-medium text-yandex-text">{vehicle.fuelConsumption} л/100км</span>
              </div>
              <div>
                <span className="text-yandex-textSecondary">Стоимость/час:</span>
                <span className="ml-2 font-medium text-yandex-text">{vehicle.costPerHour} ₽</span>
              </div>
            </div>
          </div>
        ))}

        {vehicles.length === 0 && (
          <div className="text-center py-16 bg-yandex-grayLight rounded-lg border-2 border-dashed border-yandex-grayBorder">
            <div className="max-w-md mx-auto">
              <div className="w-20 h-20 bg-yandex-blue/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Truck className="w-10 h-10 text-yandex-blue" />
              </div>
              <h3 className="text-xl font-semibold text-yandex-text mb-2">Добавьте транспортные средства</h3>
              <p className="text-base text-yandex-textSecondary mb-6">
                Укажите характеристики машин для расчета оптимальных маршрутов
              </p>
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  reset();
                  setEditingVehicle(null);
                  setIsModalOpen(true);
                }}
                className="bg-yandex-blue hover:bg-yandex-blueHover text-white"
              >
                <Plus className="w-6 h-6 mr-2" />
                Добавить первое ТС
              </Button>
              <div className="mt-6 pt-6 border-t border-yandex-grayBorder">
                <div className="flex items-start gap-3 text-left text-sm text-yandex-textSecondary">
                  <Info className="w-5 h-5 text-yandex-blue flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-yandex-text mb-1">Важно:</p>
                    <p>Укажите грузоподъемность и объем кузова, чтобы система правильно распределила грузы</p>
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
          setEditingVehicle(null);
          reset();
        }}
        title={editingVehicle ? 'Редактировать ТС' : 'Добавить ТС'}
        size="lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Название/ID машины"
            {...register('name', { required: 'Название обязательно' })}
            error={errors.name?.message}
            placeholder="Газель NEXT"
          />

          <Select
            label="Тип ТС"
            options={typeOptions}
            {...register('type', { required: true })}
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Грузоподъемность (кг)"
              type="number"
              step="1"
              {...register('capacity', { 
                required: true, 
                valueAsNumber: true,
                min: { value: 1, message: 'Минимум 1 кг' }
              })}
              error={errors.capacity?.message}
            />
            <Input
              label="Объем кузова (м³)"
              type="number"
              step="0.1"
              {...register('volume', { 
                required: true, 
                valueAsNumber: true,
                min: { value: 0.1, message: 'Минимум 0.1 м³' }
              })}
              error={errors.volume?.message}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Расход топлива (л/100км)"
              type="number"
              step="0.1"
              {...register('fuelConsumption', { 
                required: true, 
                valueAsNumber: true,
                min: { value: 1, message: 'Минимум 1 л/100км' }
              })}
              error={errors.fuelConsumption?.message}
            />
            <Input
              label="Стоимость часа работы (₽)"
              type="number"
              step="1"
              {...register('costPerHour', { 
                required: true, 
                valueAsNumber: true,
                min: { value: 1, message: 'Минимум 1 ₽' }
              })}
              error={errors.costPerHour?.message}
            />
          </div>

          <Input
            label="Водитель (необязательно)"
            {...register('driver')}
            placeholder="ФИО водителя"
          />

          <div className="flex items-center">
            <input
              type="checkbox"
              id="isActive"
              {...register('isActive')}
              className="rounded mr-2"
            />
            <label htmlFor="isActive" className="text-sm text-gray-700 dark:text-gray-300">
              Включить в ротацию
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsModalOpen(false);
                setEditingVehicle(null);
                reset();
              }}
            >
              Отмена
            </Button>
            <Button type="submit" variant="primary">
              {editingVehicle ? 'Сохранить' : 'Добавить'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

