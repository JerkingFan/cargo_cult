import { Package, Truck, Settings, BarChart3, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { DeliveryPointsTab } from './DeliveryPointsTab';
import { VehiclesTab } from './VehiclesTab';
import { SettingsTab } from './SettingsTab';
import { ResultsTab } from './ResultsTab';
import clsx from 'clsx';

const tabs = [
  { id: 'points' as const, label: 'Точки доставки', icon: Package, shortLabel: 'Точки' },
  { id: 'vehicles' as const, label: 'Транспорт', icon: Truck, shortLabel: 'Транспорт' },
  { id: 'settings' as const, label: 'Параметры', icon: Settings, shortLabel: 'Настройки' },
  { id: 'results' as const, label: 'Результаты', icon: BarChart3, shortLabel: 'Результаты' },
];

export function Sidebar() {
  const activeTab = useAppStore((state) => state.activeTab);
  const sidebarCollapsed = useAppStore((state) => state.sidebarCollapsed);
  const setActiveTab = useAppStore((state) => state.setActiveTab);
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);

  return (
    <div
      className={clsx(
        'bg-white border-r border-yandex-grayBorder flex flex-col transition-all duration-300 relative shadow-premium',
        {
          'w-[520px]': !sidebarCollapsed,
          'w-20': sidebarCollapsed,
        }
      )}
    >
      {!sidebarCollapsed ? (
        <>
          <div className="px-6 py-6 border-b border-yandex-grayBorder bg-gradient-to-r from-blue-50 to-white">
            <h1 className="text-2xl font-bold text-yandex-text leading-tight">
              Планирование маршрутов
            </h1>
            <p className="text-sm text-yandex-text mt-2 font-medium">
              Оптимизация доставки грузов
            </p>
          </div>
          
          <div className="flex border-b border-yandex-grayBorder bg-yandex-grayLight">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={clsx(
                    'flex-1 px-4 py-4 text-sm font-semibold transition-all duration-300',
                    'flex flex-col items-center gap-2 relative transform hover:scale-105',
                    {
                      'text-yandex-blue bg-white border-b-3 border-yandex-blue shadow-sm':
                        activeTab === tab.id,
                      'text-yandex-textSecondary hover:text-yandex-blue hover:bg-white/70': activeTab !== tab.id,
                    }
                  )}
                >
                  <Icon className={clsx('w-6 h-6', {
                    'text-yandex-blue': activeTab === tab.id,
                    'text-yandex-textSecondary': activeTab !== tab.id,
                  })} />
                  <span className="text-xs leading-tight">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto bg-white">
            {activeTab === 'points' && <DeliveryPointsTab />}
            {activeTab === 'vehicles' && <VehiclesTab />}
            {activeTab === 'settings' && <SettingsTab />}
            {activeTab === 'results' && <ResultsTab />}
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center py-4 gap-3 bg-yandex-grayLight">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={clsx(
                  'p-3 rounded-lg transition-all duration-200 w-12 h-12 flex items-center justify-center',
                  {
                    'bg-white text-yandex-blue shadow-yandex': activeTab === tab.id,
                    'text-yandex-textSecondary hover:bg-white/50 hover:text-yandex-text': activeTab !== tab.id,
                  }
                )}
                title={tab.label}
              >
                <Icon className="w-6 h-6" />
              </button>
            );
          })}
        </div>
      )}

      <button
        onClick={toggleSidebar}
        className="absolute -left-5 top-1/2 -translate-y-1/2 bg-white border border-yandex-grayBorder rounded-full p-2 shadow-yandex hover:shadow-yandex-hover transition-all duration-200 hover:bg-yandex-grayLight z-10"
        aria-label={sidebarCollapsed ? 'Развернуть панель' : 'Свернуть панель'}
      >
        {sidebarCollapsed ? (
          <ChevronRight className="w-4 h-4 text-yandex-textSecondary" />
        ) : (
          <ChevronLeft className="w-4 h-4 text-yandex-textSecondary" />
        )}
      </button>
    </div>
  );
}

