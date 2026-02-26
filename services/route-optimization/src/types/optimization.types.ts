export type PointType = 'depot' | 'pickup' | 'delivery';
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
  strategy?: OptimizationStrategy;
}

export interface RouteState {
  vehicleId: string;
  points: string[]; // IDs точек в порядке посещения
  currentLoad: number; // текущая загрузка в кг
  currentVolume: number; // текущий объем в м³
  arrivalTimes: number[]; // время прибытия на каждую точку (в минутах от начала дня)
  totalDistance: number;
  totalTime: number;
}

export interface OptimizationRequest {
  requestId: string;
  points: DeliveryPoint[];
  vehicles: Vehicle[];
  settings: OptimizationSettings;
}

export interface OptimizationResponse {
  requestId: string;
  routes: Route[];
  executionTime: number;
  cached: boolean;
}

export interface DistanceMatrix {
  distances: Map<string, number>;
  travelTimes: Map<string, number>;
}

