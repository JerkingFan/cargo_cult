import { useForm } from 'react-hook-form';
import { Save, RotateCcw, Route, Info, Zap, Shield, Clock, Settings as SettingsIcon } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { OptimizationSettings } from '@/types';
import { Button } from '../UI/Button';
import { Input } from '../UI/Input';
import { Tooltip } from '../UI/Tooltip';
import { useToast } from '@/contexts/ToastContext';
import { useProgress } from '@/contexts/ProgressContext';
import { useEffect } from 'react';

export function SettingsTab() {
  const settings = useAppStore((state) => state.optimizationSettings);
  const updateOptimizationSettings = useAppStore((state) => state.updateOptimizationSettings);
  const resetOptimizationSettings = useAppStore((state) => state.resetOptimizationSettings);
  const calculateRoutes = useAppStore((state) => state.calculateRoutes);
  const isCalculating = useAppStore((state) => state.isCalculating);
  const setActiveTab = useAppStore((state) => state.setActiveTab);
  const sidebarCollapsed = useAppStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);
  const { showSuccess, showError } = useToast();
  const { startProgress, updateStage, completeStage, setStageError, resetProgress } = useProgress();
  
  // Устанавливаем progress callback в window для доступа из store
  useEffect(() => {
    const callback = {
      startProgress: (stageNames: string[]) => {
        console.log('Window callback: startProgress вызван с этапами:', stageNames);
        startProgress(stageNames);
      },
      updateStage: (stageName: string, status: 'pending' | 'running' | 'completed' | 'error', progress?: number) => {
        console.log('Window callback: updateStage', { stageName, status, progress });
        updateStage(stageName, status, progress);
      },
      completeStage: (stageName: string, duration?: number) => {
        console.log('Window callback: completeStage', { stageName, duration });
        completeStage(stageName, duration);
      },
      setStageError: (stageName: string) => {
        console.log('Window callback: setStageError', { stageName });
        setStageError(stageName);
      },
    };
    
    (window as any).__progressCallback = callback;
    console.log('Progress callback установлен в window');
    
    return () => {
      delete (window as any).__progressCallback;
      console.log('Progress callback удален из window');
    };
  }, [startProgress, updateStage, completeStage, setStageError]);

  const { register, handleSubmit, watch, setValue } = useForm<OptimizationSettings>({
    defaultValues: settings,
  });

  const watchedValues = watch();

  const onSubmit = (data: OptimizationSettings) => {
    updateOptimizationSettings(data);
    showSuccess('Настройки сохранены');
  };

  const handleReset = () => {
    if (window.confirm('Сбросить настройки к значениям по умолчанию?')) {
      resetOptimizationSettings();
      // Обновляем значения формы
      Object.entries(settings).forEach(([key, value]) => {
        setValue(key as keyof OptimizationSettings, value);
      });
      showSuccess('Настройки сброшены к значениям по умолчанию');
    }
  };

  const handleCalculate = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    
    console.log('handleCalculate вызван');
    
    try {
      const currentSettings = watch();
      console.log('Текущие настройки:', currentSettings);
      
      await updateOptimizationSettings(currentSettings);
      console.log('Настройки обновлены');
      
      // Проверяем, что callback установлен
      const callback = (window as any).__progressCallback;
      console.log('Progress callback перед расчетом:', {
        exists: !!callback,
        hasStartProgress: !!callback?.startProgress,
        hasUpdateStage: !!callback?.updateStage,
        hasCompleteStage: !!callback?.completeStage,
      });
      
      await calculateRoutes();
      console.log('Расчет маршрутов завершен');
      showSuccess('Маршруты успешно рассчитаны');
      
      // Переключаемся на вкладку результатов
      setActiveTab('results');
      if (sidebarCollapsed) {
        toggleSidebar();
      }
      
      // Скрываем прогресс через 2 секунды после завершения
      setTimeout(() => {
        resetProgress();
      }, 2000);
    } catch (error) {
      console.error('Ошибка при расчете маршрутов:', error);
      showError(error instanceof Error ? error.message : 'Неизвестная ошибка');
      resetProgress();
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-yandex-text mb-1">Параметры оптимизации</h2>
          <p className="text-sm text-yandex-textSecondary">Настройте алгоритм расчета маршрутов</p>
        </div>
        <div className="flex gap-2">
          <Tooltip content="Вернуть все настройки к значениям по умолчанию">
            <Button
              variant="ghost"
              size="md"
              onClick={handleReset}
              className="text-yandex-textSecondary hover:text-yandex-text"
            >
              <RotateCcw className="w-5 h-5" />
            </Button>
          </Tooltip>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={handleCalculate}
            isLoading={isCalculating}
            tooltip="Начать расчет оптимальных маршрутов на основе всех настроек"
            className="bg-yandex-blue hover:bg-yandex-blueHover text-white"
          >
            <Route className="w-5 h-5 mr-2" />
            Рассчитать маршруты
          </Button>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="bg-yandex-grayLight p-5 rounded-lg border border-yandex-grayBorder">
          <div className="flex items-center gap-2 mb-4">
            <Zap className="w-5 h-5 text-yandex-blue" />
            <h3 className="font-semibold text-yandex-text text-lg">Критерии оптимизации</h3>
          </div>
          <p className="text-sm text-yandex-textSecondary mb-4">Выберите, что важнее при построении маршрутов</p>
          <div className="space-y-3">
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                {...register('minimizeDistance')}
                className="w-5 h-5 rounded border-yandex-grayBorder text-yandex-blue focus:ring-yandex-blue mr-3"
              />
              <span className="text-base text-yandex-text">Минимизировать пробег</span>
            </label>
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                {...register('minimizeTime')}
                className="w-5 h-5 rounded border-yandex-grayBorder text-yandex-blue focus:ring-yandex-blue mr-3"
              />
              <span className="text-base text-yandex-text">Минимизировать время</span>
            </label>
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                {...register('balanceLoad')}
                className="w-5 h-5 rounded border-yandex-grayBorder text-yandex-blue focus:ring-yandex-blue mr-3"
              />
              <span className="text-base text-yandex-text">Балансировать загрузку между машинами</span>
            </label>
          </div>
        </div>

        <div className="bg-yandex-grayLight p-5 rounded-lg border border-yandex-grayBorder">
          <div className="flex items-center gap-2 mb-4">
            <Shield className="w-5 h-5 text-yandex-blue" />
            <h3 className="font-semibold text-yandex-text text-lg">Ограничения</h3>
          </div>
          <p className="text-sm text-yandex-textSecondary mb-4">Настройте правила, которые должны соблюдаться</p>
          <div className="space-y-3">
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                {...register('strictTimeWindows')}
                className="w-5 h-5 rounded border-yandex-grayBorder text-yandex-blue focus:ring-yandex-blue mr-3"
              />
              <span className="text-base text-yandex-text">Соблюдать временные окна строго</span>
            </label>
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                {...register('considerWeightVolume')}
                className="w-5 h-5 rounded border-yandex-grayBorder text-yandex-blue focus:ring-yandex-blue mr-3"
              />
              <span className="text-base text-yandex-text">Учитывать ограничения по весу/объему</span>
            </label>
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                {...register('allowBreaks')}
                className="w-5 h-5 rounded border-yandex-grayBorder text-yandex-blue focus:ring-yandex-blue mr-3"
              />
              <span className="text-base text-yandex-text">Разрешать разрывы маршрута (обед, заправка)</span>
            </label>
          </div>
        </div>

        <div className="bg-yandex-grayLight p-5 rounded-lg border border-yandex-grayBorder">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-yandex-blue" />
            <h3 className="font-semibold text-yandex-text text-lg">Пробки</h3>
          </div>
          <p className="text-sm text-yandex-textSecondary mb-4">Учитывать ли загруженность дорог при расчете</p>
          <div className="space-y-3">
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                {...register('considerTraffic')}
                className="w-5 h-5 rounded border-yandex-grayBorder text-yandex-blue focus:ring-yandex-blue mr-3"
              />
              <span className="text-base text-yandex-text">Учитывать пробки</span>
            </label>
            {watchedValues.considerTraffic && (
              <div className="ml-8">
                <select
                  {...register('trafficMode')}
                  className="px-4 py-2.5 border border-yandex-grayBorder rounded-lg text-base bg-white text-yandex-text focus:ring-2 focus:ring-yandex-blue focus:border-yandex-blue"
                >
                  <option value="now">Режим "сейчас"</option>
                  <option value="scheduled">По расписанию</option>
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="bg-yandex-grayLight p-5 rounded-lg border border-yandex-grayBorder">
          <div className="flex items-center gap-2 mb-4">
            <SettingsIcon className="w-5 h-5 text-yandex-blue" />
            <h3 className="font-semibold text-yandex-text text-lg">Параметры маршрута</h3>
          </div>
          <p className="text-sm text-yandex-textSecondary mb-4">Настройте ограничения для маршрутов</p>
          <div className="space-y-4">
            <div>
              <Input
                label="Максимальная длина маршрута (км)"
                type="number"
                step="1"
                {...register('maxRouteLength', { 
                  required: true, 
                  valueAsNumber: true,
                  min: { value: 1, message: 'Минимальное значение: 1' }
                })}
              />
              <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
                <Info className="w-3.5 h-3.5" />
                Максимальное расстояние, которое может проехать одна машина за день
              </p>
            </div>
            <div>
              <Input
                label="Максимальное время работы водителя (часы)"
                type="number"
                step="0.5"
                {...register('maxDriverTime', { 
                  required: true, 
                  valueAsNumber: true,
                  min: { value: 1, message: 'Минимальное значение: 1' }
                })}
              />
              <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
                <Info className="w-3.5 h-3.5" />
                Сколько часов может работать водитель без перерыва
              </p>
            </div>
            <div>
              <Input
                label="Максимальное время простоя (минуты)"
                type="number"
                step="1"
                {...register('maxIdleTime', { 
                  required: true, 
                  valueAsNumber: true,
                  min: { value: 0, message: 'Минимальное значение: 0' }
                })}
              />
              <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
                <Info className="w-3.5 h-3.5" />
                Допустимое время ожидания между доставками
              </p>
            </div>
            <div>
              <Input
                label="Время на погрузку/разгрузку (минуты на точку)"
                type="number"
                step="1"
                {...register('loadingTime', { 
                  required: true, 
                  valueAsNumber: true,
                  min: { value: 0, message: 'Минимальное значение: 0' }
                })}
              />
              <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
                <Info className="w-3.5 h-3.5" />
                Среднее время на разгрузку в каждой точке доставки
              </p>
            </div>
            <div>
              <Input
                label="Коэффициент запаса времени (%)"
                type="number"
                step="1"
                {...register('timeBuffer', { 
                  required: true, 
                  valueAsNumber: true,
                  min: { value: 0, message: 'Минимальное значение: 0' },
                  max: { value: 100, message: 'Максимальное значение: 100' }
                })}
              />
              <p className="mt-1.5 text-xs text-yandex-textSecondary flex items-center gap-1">
                <Info className="w-3.5 h-3.5" />
                Запас времени на случай непредвиденных задержек (рекомендуется 10-20%)
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-yandex-grayBorder">
          <Button type="submit" variant="secondary" className="w-full">
            <Save className="w-5 h-5 mr-2" />
            Сохранить настройки как шаблон
          </Button>
        </div>
      </form>
    </div>
  );
}

