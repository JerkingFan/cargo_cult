import { Polyline, Tooltip } from 'react-leaflet';
import { Route, DeliveryPoint, Vehicle } from '@/types';
import { useEffect, useState, useMemo } from 'react';
import { getRouteThroughPoints } from '@/utils/routing';

interface RouteLineProps {
  route: Route;
  points: DeliveryPoint[];
  vehicles?: Vehicle[];
}

// Палитра цветов для маршрутов - яркие и различимые
const ROUTE_COLORS = [
  '#ff0000', // Красный
  '#0066ff', // Синий
  '#00cc00', // Зеленый
  '#ff9900', // Оранжевый
  '#9900ff', // Фиолетовый
  '#ff0099', // Розовый
  '#00ffff', // Голубой
  '#ffff00', // Желтый
  '#ff6600', // Оранжево-красный
  '#0099ff', // Светло-синий
  '#00ff99', // Бирюзовый
  '#cc00ff', // Пурпурный
  '#ff0066', // Малиновый
  '#00ffcc', // Аквамарин
  '#ffcc00', // Золотой
];

/**
 * Получить цвет маршрута для машины на основе vehicleId
 */
function getRouteColor(vehicleId: string, vehicles: Vehicle[]): string {
  // Находим индекс машины в списке активных машин
  const activeVehicles = vehicles.filter(v => v.isActive).sort((a, b) => a.id.localeCompare(b.id));
  const vehicleIndex = activeVehicles.findIndex(v => v.id === vehicleId);
  
  if (vehicleIndex >= 0) {
    return ROUTE_COLORS[vehicleIndex % ROUTE_COLORS.length];
  }
  
  // Если не найдена в активных, используем хеш от ID
  let hash = 0;
  for (let i = 0; i < vehicleId.length; i++) {
    hash = vehicleId.charCodeAt(i) + ((hash << 5) - hash);
  }
  return ROUTE_COLORS[Math.abs(hash) % ROUTE_COLORS.length];
}

export function RouteLine({ route, points, vehicles = [] }: RouteLineProps) {
  // Находим машину для этого маршрута
  const vehicle = vehicles.find(v => v.id === route.vehicleId);
  const driverName = vehicle?.driver || 'Не указан';
  
  // Получаем цвет маршрута для этой машины
  const routeColor = useMemo(() => getRouteColor(route.vehicleId, vehicles), [route.vehicleId, vehicles]);
  
  const [routeCoordinates, setRouteCoordinates] = useState<[number, number][]>([]);

  useEffect(() => {
    // Если маршрут улучшен через ML, всегда запрашиваем новые координаты
    if (route.improvedByAI) {
      console.log('RouteLine: маршрут улучшен через ML, очищаем старые координаты и запрашиваем новые');
      setRouteCoordinates([]);
      // Продолжаем выполнение, чтобы запросить новые координаты через OSRM
    } else if (route.routeCoordinates && route.routeCoordinates.length > 0) {
      // Если координаты сохранены и маршрут не улучшен, используем их
      console.log('RouteLine: используем сохраненные координаты маршрута');
      setRouteCoordinates(route.routeCoordinates);
      return;
    }

    // Получаем координаты точек по порядку
    const pointCoords: [number, number][] = [];
    
    route.points.forEach((pointId) => {
      const point = points.find((p) => p.id === pointId);
      if (point) {
        pointCoords.push(point.coordinates);
      }
    });

    if (pointCoords.length < 2) {
      console.warn('RouteLine: недостаточно точек для маршрута:', pointCoords.length);
      setRouteCoordinates([]);
      return;
    }

    // Получаем маршрут через OSRM по дорогам (только маршруты по улицам!)
    console.log(`RouteLine: запрос маршрута для ${pointCoords.length} точек через OSRM по дорогам (vehicleId: ${route.vehicleId})`);
    
    // Добавляем таймаут для всего запроса (30 секунд максимум)
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Таймаут запроса к OSRM (30 сек)')), 30000);
    });
    
    // Получаем маршрут через OSRM по дорогам с общим таймаутом
    Promise.race([getRouteThroughPoints(pointCoords), timeoutPromise])
      .then((result: any) => {
        console.log(`RouteLine (${route.vehicleId}): получен ответ от OSRM, координат:`, result.coordinates?.length);
        // Используем только маршрут через дороги
        if (result.coordinates && result.coordinates.length >= 2) {
          setRouteCoordinates(result.coordinates);
          console.log(`RouteLine (${route.vehicleId}): установлен маршрут по дорогам (${result.coordinates.length} точек)`);
        } else {
          console.warn(`RouteLine (${route.vehicleId}): OSRM вернул недостаточно координат, используем прямые линии как fallback`);
          // Fallback: используем прямые линии между точками
          setRouteCoordinates(pointCoords);
        }
      })
      .catch((error) => {
        console.error(`RouteLine (${route.vehicleId}): ошибка получения маршрута по дорогам:`, error?.message || error);
        // Fallback: используем прямые линии между точками, если OSRM не работает
        console.log(`RouteLine (${route.vehicleId}): используем прямые линии как fallback (${pointCoords.length} точек)`);
        setRouteCoordinates(pointCoords);
      });
  }, [route, points, route.improvedByAI, route.routeCoordinates]);

  if (routeCoordinates.length < 2) {
    console.log('RouteLine: координаты пустые, не отрисовываем линию');
    return null;
  }
  
  console.log(`RouteLine: отрисовка линии с ${routeCoordinates.length} точками`);

  return (
    <Polyline
      positions={routeCoordinates}
      color={routeColor}
      weight={3}
      opacity={0.9}
    >
      <Tooltip>
        <div className="text-xs">
          <p className="font-semibold">Маршрут {vehicle?.name || route.vehicleId}</p>
          <p className="text-blue-600 font-medium">Водитель: {driverName}</p>
          <p>Расстояние: {route.totalDistance.toFixed(1)} км</p>
          <p>Время: {Math.floor(route.totalTime / 60)}ч {route.totalTime % 60}м</p>
        </div>
      </Tooltip>
    </Polyline>
  );
}

