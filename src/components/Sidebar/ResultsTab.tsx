import { useState } from 'react';
import { Mail, FileSpreadsheet, FileText, ChevronDown, ChevronUp, Sparkles, Info, Route } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { Button } from '../UI/Button';
import { improveRoutesWithML } from '@/utils/mlRouteImprovement';
import { useToast } from '@/contexts/ToastContext';

export function ResultsTab() {
  const routes = useAppStore((state) => state.routes);
  const { showSuccess, showError, showInfo } = useToast();
  const points = useAppStore((state) => state.points);
  const vehicles = useAppStore((state) => state.vehicles);
  const optimizationSettings = useAppStore((state) => state.optimizationSettings);
  const [expandedRoutes, setExpandedRoutes] = useState<string[]>([]);
  const [isImproving, setIsImproving] = useState(false);

  const toggleRoute = (vehicleId: string) => {
    setExpandedRoutes(prev =>
      prev.includes(vehicleId)
        ? prev.filter(id => id !== vehicleId)
        : [...prev, vehicleId]
    );
  };

  // Вычисление статистики
  const totalPoints = points.filter(p => p.type !== 'depot').length;
  const totalVehicles = routes.length;
  const totalDistance = routes.reduce((sum, r) => {
    const dist = r.totalDistance || 0;
    return sum + (isNaN(dist) ? 0 : dist);
  }, 0);
  const totalTime = routes.reduce((sum, r) => {
    const time = r.totalTime || 0;
    return sum + (isNaN(time) ? 0 : time);
  }, 0);
  const avgLoad = routes.length > 0
    ? Math.round(
        routes.reduce((sum, r) => {
          const vehicle = vehicles.find(v => v.id === r.vehicleId);
          if (!vehicle) return sum;
          const routeWeight = r.points
            .slice(1, -1)
            .reduce((w, pId) => {
              const point = points.find(p => p.id === pId);
              return w + (point?.cargo.weight || 0);
            }, 0);
          const load = (routeWeight / vehicle.capacity) * 100;
          return sum + Math.min(load, 100);
        }, 0) / routes.length
      )
    : 0;
  
  // Вычисление экономии (примерная оценка на основе расстояния и времени)
  const calculateSavings = () => {
    if (routes.length === 0) return 0;
    
    // Базовая стоимость: топливо + время водителя
    const fuelCostPerKm = 50; // рублей за км (примерно)
    const driverCostPerHour = 500; // рублей за час (примерно)
    
    const fuelCost = totalDistance * fuelCostPerKm;
    const driverCost = (totalTime / 60) * driverCostPerHour;
    const totalCost = fuelCost + driverCost;
    
    // Примерная экономия (можно улучшить через сравнение с базовым решением)
    // Пока просто показываем общую стоимость как отрицательную экономию
    return Math.round(totalCost);
  };
  
  const savings = calculateSavings();

  const getVehicleName = (vehicleId: string) => {
    return vehicles.find(v => v.id === vehicleId)?.name || vehicleId;
  };


  const handleExportPDF = () => {
    // TODO: Реализовать экспорт в PDF
    showInfo('Экспорт в PDF (функция в разработке)');
  };

  const handleExportExcel = () => {
    // TODO: Реализовать экспорт в Excel
    showInfo('Экспорт в Excel (функция в разработке)');
  };

  const handleSendEmail = () => {
    // TODO: Реализовать отправку на почту
    showInfo('Отправка на почту водителям (функция в разработке)');
  };

  const handleImproveWithML = async () => {
    if (routes.length === 0) {
      showError('Сначала рассчитайте маршруты');
      return;
    }

    setIsImproving(true);
    try {
      const improvedRoutes = await improveRoutesWithML(
        routes,
        points,
        vehicles,
        optimizationSettings
      );
      
      // Обновляем маршруты в store
      useAppStore.setState({ routes: improvedRoutes });
      
      // Принудительно обновляем компонент для пересчета статистики
      // (useState обновит компонент автоматически через useAppStore)
      
      showSuccess(`Маршруты улучшены через ML! Обновлено ${improvedRoutes.length} маршрутов. Новые маршруты будут отображены на карте через несколько секунд.`);
    } catch (error: any) {
      console.error('Ошибка улучшения маршрутов:', error);
      
      let errorMessage = 'Не удалось улучшить маршруты';
      if (error.message) {
        if (error.message.includes('недоступен')) {
          errorMessage = 'ML сервис недоступен. Убедитесь, что сервис запущен на порту 8008.';
        } else {
          errorMessage = error.message;
        }
      }
      
      showError(errorMessage);
    } finally {
      setIsImproving(false);
    }
  };

  if (routes.length === 0) {
    return (
      <div className="p-6">
          <div className="text-center py-16 bg-yandex-grayLight rounded-lg border-2 border-dashed border-yandex-grayBorder">
          <div className="max-w-md mx-auto">
            <div className="w-20 h-20 bg-yandex-blue/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <Route className="w-10 h-10 text-yandex-blue" />
            </div>
            <h3 className="text-xl font-semibold text-yandex-text mb-2">Маршруты не рассчитаны</h3>
            <p className="text-base text-yandex-textSecondary mb-6">
              Рассчитайте оптимальные маршруты для ваших точек доставки
            </p>
            <div className="flex items-start gap-3 text-left text-sm text-yandex-textSecondary bg-white p-4 rounded-lg border border-yandex-grayBorder">
              <Info className="w-5 h-5 text-yandex-blue flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-yandex-text mb-1">Как рассчитать маршруты:</p>
                <ol className="list-decimal list-inside space-y-1 text-left">
                  <li>Добавьте точки доставки на карте</li>
                  <li>Добавьте транспортные средства</li>
                  <li>Перейдите на вкладку "Параметры"</li>
                  <li>Нажмите "Рассчитать маршруты"</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2 text-yandex-text">Результаты расчета</h2>
        <p className="text-sm text-yandex-textSecondary mb-6">Статистика и детали маршрутов</p>
        
        {/* Статистика */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="p-6 bg-gradient-to-br from-blue-50 to-white border-2 border-yandex-grayBorder rounded-xl shadow-premium hover:shadow-premium-hover transition-all duration-300 transform hover:scale-105">
                <div className="text-4xl font-bold text-yandex-text mb-2">{totalPoints}</div>
                <div className="text-sm font-semibold text-yandex-text">Точек доставки</div>
              </div>
              <div className="p-6 bg-gradient-to-br from-green-50 to-white border-2 border-yandex-grayBorder rounded-xl shadow-premium hover:shadow-premium-hover transition-all duration-300 transform hover:scale-105">
                <div className="text-4xl font-bold text-yandex-text mb-2">{totalVehicles}</div>
                <div className="text-sm font-semibold text-yandex-textSecondary">Машин используется</div>
              </div>
              <div className="p-6 bg-gradient-to-br from-purple-50 to-white border-2 border-yandex-grayBorder rounded-xl shadow-premium hover:shadow-premium-hover transition-all duration-300 transform hover:scale-105">
                <div className="text-4xl font-bold text-yandex-text mb-2">{totalDistance.toFixed(1)}</div>
                <div className="text-sm font-semibold text-yandex-textSecondary">Общий пробег (км)</div>
              </div>
              <div className="p-6 bg-gradient-to-br from-orange-50 to-white border-2 border-yandex-grayBorder rounded-xl shadow-premium hover:shadow-premium-hover transition-all duration-300 transform hover:scale-105">
                <div className="text-4xl font-bold text-yandex-text mb-2">
                  {isNaN(totalTime) || totalTime === 0 ? '-' : `${Math.floor(totalTime / 60)}ч ${Math.floor(totalTime % 60)}м`}
                </div>
                <div className="text-sm font-semibold text-yandex-textSecondary">Общее время</div>
              </div>
              <div className="p-6 bg-gradient-to-br from-pink-50 to-white border-2 border-yandex-grayBorder rounded-xl shadow-premium hover:shadow-premium-hover transition-all duration-300 transform hover:scale-105">
                <div className="text-4xl font-bold text-yandex-text mb-2">{avgLoad}%</div>
                <div className="text-sm font-semibold text-yandex-textSecondary">Средняя загрузка</div>
              </div>
              <div className="p-6 bg-gradient-to-br from-indigo-50 to-white border-2 border-yandex-grayBorder rounded-xl shadow-premium hover:shadow-premium-hover transition-all duration-300 transform hover:scale-105">
                <div className="text-4xl font-bold text-yandex-text mb-2">
                  {isNaN(savings) || savings === 0 ? '-' : `${savings.toLocaleString('ru-RU')} ₽`}
                </div>
                <div className="text-sm font-semibold text-yandex-textSecondary">Стоимость маршрутов</div>
              </div>
            </div>

        {/* Кнопки экспорта и улучшения */}
        <div className="flex flex-wrap gap-2 mb-6">
          <Button
            variant="primary"
            size="md"
            onClick={handleImproveWithML}
            isLoading={isImproving}
            disabled={isImproving || routes.length === 0}
            tooltip="Использовать нейронную сеть для улучшения маршрутов"
            className="bg-yandex-blue hover:bg-yandex-blueHover text-white"
          >
            <Sparkles className="w-5 h-5 mr-2" />
            Улучшить нейронкой
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={handleExportPDF}
            tooltip="Скачать маршруты в формате PDF для печати"
          >
            <FileText className="w-5 h-5 mr-2" />
            Экспорт PDF
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={handleExportExcel}
            tooltip="Скачать детальную таблицу маршрутов в Excel"
          >
            <FileSpreadsheet className="w-5 h-5 mr-2" />
            Экспорт Excel
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={handleSendEmail}
            tooltip="Отправить маршруты водителям по электронной почте"
          >
            <Mail className="w-5 h-5 mr-2" />
            Отправить водителям
          </Button>
        </div>
      </div>

      {/* Список маршрутов */}
      <div className="space-y-3">
        <h3 className="font-semibold text-yandex-text text-lg mb-3">Маршруты по машинам</h3>
        {routes.map((route) => {
          const isExpanded = expandedRoutes.includes(route.vehicleId);
          return (
                <div key={route.vehicleId} className="border-2 border-yandex-grayBorder rounded-xl bg-white shadow-premium hover:shadow-premium-hover transition-all duration-300 transform hover:scale-[1.01]">
              <button
                onClick={() => toggleRoute(route.vehicleId)}
                className="w-full p-4 flex items-center justify-between hover:bg-yandex-grayLight transition-colors group"
                title={isExpanded ? 'Свернуть детали маршрута' : 'Развернуть детали маршрута'}
              >
                <div className="text-left">
                  <div className="font-semibold text-yandex-text text-base">
                    {getVehicleName(route.vehicleId)}
                  </div>
                  <div className="text-sm text-yandex-textSecondary mt-1">
                    {route.totalDistance.toFixed(1)} км • {' '}
                    {Math.floor(route.totalTime / 60)}ч {route.totalTime % 60}м • {' '}
                    {route.points.length - 2} точек
                  </div>
                </div>
                {isExpanded ? (
                  <ChevronUp className="w-5 h-5 text-yandex-textSecondary" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-yandex-textSecondary" />
                )}
              </button>

              {isExpanded && (
                <div className="px-4 pb-4 space-y-3 border-t border-yandex-grayBorder">
                  <div className="pt-3 space-y-2">
                    {route.points.map((pointId, index) => {
                      const point = points.find(p => p.id === pointId);
                      const isDepot = point?.type === 'depot';
                      const arrivalTime = index > 0 ? route.times[index - 1] : route.times[0];
                      
                      return (
                        <div key={`${route.vehicleId}-${pointId}-${index}`} className="flex items-start gap-3">
                          <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold bg-blue-100 text-blue-700">
                            {index + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-sm font-medium ${
                                isDepot ? 'text-green-700' : 'text-yandex-text'
                              }`}>
                                {point ? (isDepot ? 'База' : point.address) : pointId}
                              </span>
                              {isDepot && (
                                <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded font-medium">
                                  База
                                </span>
                              )}
                            </div>
                            {arrivalTime && (
                              <div className="text-xs text-yandex-textSecondary mt-0.5">
                                Прибытие: {arrivalTime}
                              </div>
                            )}
                            {index < route.distances.length && route.distances[index] > 0 && (
                              <div className="text-xs text-yandex-textSecondary">
                                Расстояние: {route.distances[index].toFixed(1)} км
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

