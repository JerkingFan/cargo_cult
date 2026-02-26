export type PointType = 'depot' | 'pickup' | 'delivery';

export type TabType = 'points' | 'vehicles' | 'settings' | 'results';

export type Priority = 'low' | 'medium' | 'high';

export type VehicleType = 'car' | 'van' | 'truck';

export type OptimizationStrategy = 'FASTEST' | 'BALANCED' | 'OPTIMAL';

export interface DeliveryPoint {
  id: string;
  type: PointType;
  address: string;
  coordinates: [number, number]; // [lat, lng]
  timeWindow: {
    start: string; // HH:mm
    end: string; // HH:mm
  };
  cargo: {
    weight: number; // кг
    volume: number; // м³
    type?: string;
  };
  priority: Priority;
  notes?: string;
}

export interface Vehicle {
  id: string;
  name: string;
  type: VehicleType;
  capacity: number; // кг
  volume: number; // м³
  fuelConsumption: number; // л/100км
  costPerHour: number;
  driver?: string;
  isActive: boolean;
}

export interface Route {
  vehicleId: string;
  points: string[]; // IDs точек в порядке посещения
  distances: number[]; // расстояния между точками в км
  times: string[]; // время прибытия на каждую точку (HH:mm)
  totalDistance: number; // км
  totalTime: number; // в минутах
  routeCoordinates?: [number, number][]; // координаты маршрута через дороги [lat, lng][]
  improvedByAI?: boolean; // флаг, что маршрут был улучшен через ML
}

export interface OptimizationSettings {
  minimizeDistance: boolean;
  minimizeTime: boolean;
  considerTraffic: boolean;
  trafficMode: 'now' | 'scheduled';
  strictTimeWindows: boolean;
  balanceLoad: boolean;
  considerWeightVolume: boolean;
  allowBreaks: boolean;
  maxRouteLength: number; // км
  maxDriverTime: number; // часы
  maxIdleTime: number; // минуты
  loadingTime: number; // минуты на точку
  timeBuffer: number; // коэффициент запаса времени (%)
  strategy?: OptimizationStrategy; // стратегия оптимизации
}

