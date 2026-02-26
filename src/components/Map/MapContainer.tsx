import { MapContainer as LeafletMap, TileLayer } from 'react-leaflet';
import { DeliveryPoint, Route } from '@/types';
import { MapMarker } from './MapMarker';
import { RouteLine } from './RouteLine';
import { MapControls } from './MapControls';
import { SimpleRoute } from './SimpleRoute';
import { useAppStore } from '@/stores/useAppStore';
import 'leaflet/dist/leaflet.css';

interface MapContainerProps {
  points: DeliveryPoint[];
  routes: Route[];
  showSimpleRoute?: boolean;
  onMapClick?: (coordinates: [number, number]) => void;
  onMarkerClick?: (pointId: string) => void;
}

export function MapContainer({
  points,
  routes,
  showSimpleRoute = false,
  onMapClick,
  onMarkerClick,
}: MapContainerProps) {
  const center: [number, number] = [55.7558, 37.6176]; // Москва
  const vehicles = useAppStore((state) => state.vehicles);

  // Используем светлые тайлы в стиле Яндекс.Карт
  const lightTileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

  return (
    <div className="relative w-full h-full">
      <LeafletMap
        center={center}
        zoom={11}
        style={{ height: '100%', width: '100%' }}
        className="z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url={lightTileUrl}
        />
        
        {points.map((point) => (
          <MapMarker
            key={point.id}
            point={point}
            onClick={() => onMarkerClick?.(point.id)}
          />
        ))}
        
        {routes.map((route, index) => {
          if (index === 0) {
            console.log('MapContainer: отрисовка', routes.length, 'маршрутов');
            routes.forEach((r, i) => {
              console.log(`  Маршрут ${i + 1}: vehicleId=${r.vehicleId}, точек=${r.points.length}, расстояние=${r.totalDistance.toFixed(1)}км`);
            });
          }
          return (
          <RouteLine
            key={`route-${route.vehicleId}-${index}`}
            route={route}
            points={points}
            vehicles={vehicles}
          />
          );
        })}
        
        <SimpleRoute points={points} isVisible={showSimpleRoute} />
        
        <MapControls onMapClick={onMapClick} />
      </LeafletMap>
    </div>
  );
}

