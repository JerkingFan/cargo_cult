import { Package, Users, Settings } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { Button } from '../UI/Button';
import clsx from 'clsx';

interface MapActionButton {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tab: 'points' | 'vehicles' | 'settings' | 'results';
  onClick?: () => void;
}

const actionButtons: MapActionButton[] = [
  {
    id: 'points',
    label: 'Изучить точки доставок',
    icon: Package,
    tab: 'points',
  },
  {
    id: 'vehicles',
    label: 'Изучить состав водителей',
    icon: Users,
    tab: 'vehicles',
  },
  {
    id: 'settings',
    label: 'Построение маршрута',
    icon: Settings,
    tab: 'settings',
  },
];

export function MapActionButtons() {
  const sidebarCollapsed = useAppStore((state) => state.sidebarCollapsed);
  const activeTab = useAppStore((state) => state.activeTab);
  const setActiveTab = useAppStore((state) => state.setActiveTab);
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);

  const handleButtonClick = (button: MapActionButton) => {
    // Если сайдбар открыт и это та же вкладка - закрываем сайдбар
    if (!sidebarCollapsed && activeTab === button.tab) {
      toggleSidebar();
    } else {
      // Иначе открываем сайдбар и переключаем на нужную вкладку
      setActiveTab(button.tab);
      if (sidebarCollapsed) {
        toggleSidebar();
      }
      if (button.onClick) {
        button.onClick();
      }
    }
  };

  return (
    <div className="absolute left-6 top-1/2 -translate-y-1/2 z-[100] flex flex-col gap-4 animate-fade-in">
      {actionButtons.map((button, index) => {
        const Icon = button.icon;
        const isActive = activeTab === button.tab && !sidebarCollapsed;

        return (
          <Button
            key={button.id}
            variant={isActive ? 'primary' : 'secondary'}
            size="lg"
            onClick={() => handleButtonClick(button)}
            className={clsx(
              'w-full min-w-[260px] justify-start text-left px-6 py-5 h-auto font-bold shadow-premium hover:shadow-premium-hover transition-all duration-300',
              'transform hover:scale-105 hover:-translate-y-1',
              'animate-slide-up',
              {
                'bg-[linear-gradient(135deg,#0066ff_0%,#0052cc_100%)] text-white border-2 border-transparent hover:shadow-glow': isActive,
                'bg-white text-yandex-text border-2 border-yandex-grayBorder hover:border-yandex-blue hover:bg-gradient-to-br hover:from-white hover:to-blue-50': !isActive,
              }
            )}
            style={{ animationDelay: `${index * 50}ms` }}
            tooltip={button.label}
          >
            <div className={clsx(
              'w-10 h-10 rounded-lg flex items-center justify-center mr-4 transition-all duration-300',
              {
                'bg-white/20': isActive,
                'bg-yandex-blue/10 text-yandex-blue group-hover:bg-yandex-blue/20': !isActive,
              }
            )}>
              <Icon className="w-5 h-5" />
            </div>
            <span className="text-base font-bold tracking-tight">{button.label}</span>
          </Button>
        );
      })}
    </div>
  );
}

