import { useMap, useMapEvents } from 'react-leaflet';
import { useEffect } from 'react';

interface MapControlsProps {
  onMapClick?: (coordinates: [number, number]) => void;
}

export function MapControls({ onMapClick }: MapControlsProps) {
  const map = useMap();

  useMapEvents({
    click: (e) => {
      const { lat, lng } = e.latlng;
      onMapClick?.([lat, lng]);
    },
  });

  // Инициализация карты (если нужно)
  useEffect(() => {
    // Можно добавить дополнительные настройки карты здесь
  }, [map]);

  return null;
}



