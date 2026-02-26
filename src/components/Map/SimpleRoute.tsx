import { Polyline } from 'react-leaflet';
import { DeliveryPoint } from '@/types';
import { useEffect, useState } from 'react';
import { getRouteThroughPoints } from '@/utils/routing';

interface SimpleRouteProps {
  points: DeliveryPoint[];
  isVisible: boolean;
}

export function SimpleRoute({ points, isVisible }: SimpleRouteProps) {
  const [routeCoordinates, setRouteCoordinates] = useState<[number, number][]>([]);

  useEffect(() => {
    if (!isVisible || points.length < 2) {
      setRouteCoordinates([]);
      return;
    }

    // Сортируем точки: сначала база (depot), потом остальные в порядке добавления
    const sortedPoints = [...points].sort((a, b) => {
      if (a.type === 'depot') return -1;
      if (b.type === 'depot') return 1;
      return 0;
    });

    const pointCoords: [number, number][] = sortedPoints.map(p => p.coordinates);

    getRouteThroughPoints(pointCoords)
      .then((result) => {
        setRouteCoordinates(result.coordinates);
      })
      .catch((error) => {
        console.error('Error loading simple route:', error);
        // В случае ошибки используем прямые линии
        setRouteCoordinates(pointCoords);
      });
  }, [points, isVisible]);

  if (!isVisible || routeCoordinates.length < 2) return null;

  return (
    <Polyline
      positions={routeCoordinates}
      color="#10b981"
      weight={4}
      opacity={0.8}
      dashArray="10, 5"
    />
  );
}



