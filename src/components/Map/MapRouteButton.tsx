import { Route } from 'lucide-react';
import { Button } from '../UI/Button';

interface MapRouteButtonProps {
  onClick: () => void;
  isActive: boolean;
}

export function MapRouteButton({ onClick, isActive }: MapRouteButtonProps) {
  return (
    <div className="absolute top-6 right-6 z-[1000]">
      <Button
        variant={isActive ? 'primary' : 'secondary'}
        size="md"
        onClick={onClick}
        className="shadow-yandex-hover"
      >
        <Route className="w-5 h-5 mr-2" />
        {isActive ? 'Скрыть маршрут' : 'Проложить маршрут'}
      </Button>
    </div>
  );
}



