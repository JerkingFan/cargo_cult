import { Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { DeliveryPoint, PointType } from '@/types';

interface MapMarkerProps {
  point: DeliveryPoint;
  onClick?: () => void;
}

// Создаем иконки для разных типов точек
const getIcon = (type: PointType) => {
  const iconColors: Record<PointType, string> = {
    depot: 'green',
    pickup: 'blue',
    delivery: 'red',
  };

  const color = iconColors[type];

  return L.divIcon({
    className: 'custom-marker',
    html: `
      <div style="
        background-color: ${color};
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 3px solid white;
        box-shadow: 0 2px 4px rgba(0,0,0,0.3);
        cursor: pointer;
      "></div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
};

const typeLabels: Record<PointType, string> = {
  depot: 'База',
  pickup: 'Забор',
  delivery: 'Доставка',
};

export function MapMarker({ point, onClick }: MapMarkerProps) {
  return (
    <Marker
      position={point.coordinates}
      icon={getIcon(point.type)}
      eventHandlers={{
        click: onClick,
      }}
    >
      <Popup>
        <div className="p-2">
          <h3 className="font-semibold text-sm mb-1">
            {typeLabels[point.type]}
          </h3>
          <p className="text-xs text-gray-600 mb-1">{point.address}</p>
          <p className="text-xs text-gray-500">
            Окно: {point.timeWindow.start} - {point.timeWindow.end}
          </p>
          {point.cargo.weight > 0 && (
            <p className="text-xs text-gray-500">
              Груз: {point.cargo.weight} кг, {point.cargo.volume} м³
            </p>
          )}
        </div>
      </Popup>
    </Marker>
  );
}



