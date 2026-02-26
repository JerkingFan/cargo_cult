import { useState, useEffect } from 'react';
import { Sidebar } from '../Sidebar/Sidebar';
import { MapContainer } from '../Map/MapContainer';
import { MapSearch } from '../Map/MapSearch';
import { MapRouteButton } from '../Map/MapRouteButton';
import { MapActionButtons } from '../Map/MapActionButtons';
import { useAppStore } from '@/stores/useAppStore';
import { reverseGeocode } from '@/utils/geocoding';
import { ToastProvider, useToast } from '@/contexts/ToastContext';
import { ProgressProvider, useProgress } from '@/contexts/ProgressContext';
import { ProgressBar } from '../UI/ProgressBar';
import { Button } from '../UI/Button';
import { MapPin, X, Plus } from 'lucide-react';

function AppLayoutContent() {
  const points = useAppStore((state) => state.points);
  const routes = useAppStore((state) => state.routes);
  const setSelectedPoint = useAppStore((state) => state.setSelectedPoint);
  const addPoint = useAppStore((state) => state.addPoint);
  const calculateRoutes = useAppStore((state) => state.calculateRoutes);
  const { showSuccess, showError } = useToast();
  const { stages, overallProgress, currentStage, isVisible: isProgressVisible, hideProgress } = useProgress();
  const [showSimpleRoute, setShowSimpleRoute] = useState(false);
  const [isAddingPoint, setIsAddingPoint] = useState(false);
  const [showMapHint, setShowMapHint] = useState(true);

  // Скрываем подсказку после добавления первой точки
  useEffect(() => {
    if (points.length > 0 && showMapHint) {
      setShowMapHint(false);
    }
  }, [points.length, showMapHint]);

  const handleMapClick = async (coordinates: [number, number]) => {
    // Проверяем, не кликнули ли на существующую точку
    const closestPoint = points.reduce((closest, point) => {
      const dist = Math.sqrt(
        Math.pow(point.coordinates[0] - coordinates[0], 2) +
        Math.pow(point.coordinates[1] - coordinates[1], 2)
      );
      const closestDist = closest
        ? Math.sqrt(
            Math.pow(closest.coordinates[0] - coordinates[0], 2) +
            Math.pow(closest.coordinates[1] - coordinates[1], 2)
          )
        : Infinity;
      return dist < closestDist ? point : closest;
    }, null as typeof points[0] | null);

    // Если кликнули очень близко к существующей точке - выделяем её
    if (closestPoint) {
      const dist = Math.sqrt(
        Math.pow(closestPoint.coordinates[0] - coordinates[0], 2) +
        Math.pow(closestPoint.coordinates[1] - coordinates[1], 2)
      );
      // Порог ~1 км (примерно 0.01 градуса)
      if (dist < 0.01) {
        setSelectedPoint(closestPoint.id);
        return;
      }
    }

    // Если кликнули на пустое место - добавляем новую точку
    if (isAddingPoint) return; // Предотвращаем множественные клики

    setIsAddingPoint(true);
    try {
      // Получаем адрес по координатам (обратное геокодирование)
      const address = await reverseGeocode(coordinates);

      // Создаем новую точку с дефолтными значениями
      const newPoint = {
        type: 'delivery' as const,
        address,
        coordinates,
        timeWindow: {
          start: '09:00',
          end: '18:00',
        },
        cargo: {
          weight: 0,
          volume: 0,
        },
        priority: 'medium' as const,
      };

      // Добавляем точку
      await addPoint(newPoint);

      // Если уже есть рассчитанные маршруты - автоматически пересчитываем
      if (routes.length > 0) {
        console.log('Автоматический перерасчет маршрутов после добавления точки');
        try {
          await calculateRoutes();
          showSuccess('Точка добавлена, маршруты пересчитаны');
          // Переключаемся на результаты после пересчета
          useAppStore.getState().setActiveTab('results');
          if (useAppStore.getState().sidebarCollapsed) {
            useAppStore.getState().toggleSidebar();
          }
        } catch (error) {
          console.error('Ошибка автоматического пересчета маршрутов:', error);
          showError('Точка добавлена, но не удалось пересчитать маршруты');
        }
      } else {
        showSuccess('Точка успешно добавлена');
      }
    } catch (error: any) {
      console.error('Ошибка добавления точки:', error);
      showError(error?.message || 'Ошибка при добавлении точки');
    } finally {
      setIsAddingPoint(false);
    }
  };

  const handleMarkerClick = (pointId: string) => {
    setSelectedPoint(pointId);
  };

  return (
    <div className="flex h-screen bg-yandex-gray">
      <Sidebar />
      <div className="flex-1 relative">
        <MapContainer
          points={points}
          routes={routes}
          showSimpleRoute={showSimpleRoute}
          onMapClick={handleMapClick}
          onMarkerClick={handleMarkerClick}
        />
        <MapSearch />
        <MapRouteButton
          onClick={() => setShowSimpleRoute(!showSimpleRoute)}
          isActive={showSimpleRoute}
        />
        
        {/* Вертикальная панель кнопок слева */}
        <MapActionButtons />
        
        {/* Большая плавающая кнопка "Добавить точку" */}
        <div className="absolute bottom-6 right-6 z-[100]">
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              // Переключаемся на вкладку точек и открываем модальное окно
              useAppStore.getState().setActiveTab('points');
              // Открываем сайдбар если закрыт
              if (useAppStore.getState().sidebarCollapsed) {
                useAppStore.getState().toggleSidebar();
              }
              // Триггерим событие для открытия модального окна
              setTimeout(() => {
                window.dispatchEvent(new CustomEvent('openAddPointModal'));
              }, 100);
            }}
            className="bg-yandex-blue hover:bg-yandex-blueHover text-white shadow-yandex-hover text-lg px-6 py-4 h-auto font-semibold"
            tooltip="Добавить новую точку доставки"
          >
            <Plus className="w-6 h-6 mr-2" />
            Добавить точку
          </Button>
        </div>
        {isAddingPoint && (
          <div className="absolute top-20 left-1/2 transform -translate-x-1/2 z-[1000] bg-yandex-blue text-white px-6 py-4 rounded-lg shadow-yandex-hover flex items-center gap-3 border-2 border-white">
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent"></div>
            <div>
              <span className="font-semibold block">Добавление точки...</span>
              <span className="text-sm text-blue-100">Определяем адрес по координатам</span>
            </div>
          </div>
        )}
        <ProgressBar
          stages={stages}
          currentStage={currentStage}
          overallProgress={overallProgress}
          isVisible={isProgressVisible}
          onClose={hideProgress}
        />
        {showMapHint && points.length === 0 && (
          <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 z-[1000] bg-white border-2 border-yandex-blue rounded-lg shadow-yandex-hover px-6 py-4 max-w-md">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-yandex-blue/10 rounded-full flex items-center justify-center flex-shrink-0">
                <MapPin className="w-5 h-5 text-yandex-blue" />
              </div>
              <div className="flex-1">
                <h4 className="font-semibold text-yandex-text mb-1">Добавьте точки на карте</h4>
                <p className="text-sm text-yandex-textSecondary mb-2">
                  Кликните в любом месте на карте, чтобы добавить точку доставки
                </p>
                <p className="text-xs text-yandex-textSecondary">
                  Или используйте большую кнопку "Добавить точку" справа внизу на карте
                </p>
              </div>
              <button
                onClick={() => setShowMapHint(false)}
                className="p-1 hover:bg-yandex-grayLight rounded transition-colors text-yandex-textSecondary hover:text-yandex-text flex-shrink-0"
                aria-label="Закрыть подсказку"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AppLayout() {
  return (
    <ToastProvider>
      <ProgressProvider>
        <AppLayoutContent />
      </ProgressProvider>
    </ToastProvider>
  );
}

