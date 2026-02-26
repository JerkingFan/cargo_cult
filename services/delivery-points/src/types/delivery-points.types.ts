export type PointType = 'depot' | 'pickup' | 'delivery';
export type Priority = 'low' | 'medium' | 'high';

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

export interface DeliveryPointDb {
  id: string;
  type: PointType;
  address: string;
  coordinates: [number, number];
  time_window_start: string;
  time_window_end: string;
  cargo_weight: number;
  cargo_volume: number;
  cargo_type?: string | null;
  priority: Priority;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateDeliveryPointDto {
  type: PointType;
  address: string;
  coordinates: [number, number];
  timeWindow: {
    start: string;
    end: string;
  };
  cargo: {
    weight: number;
    volume: number;
    type?: string;
  };
  priority: Priority;
  notes?: string;
}

export interface UpdateDeliveryPointDto {
  type?: PointType;
  address?: string;
  coordinates?: [number, number];
  timeWindow?: {
    start: string;
    end: string;
  };
  cargo?: {
    weight?: number;
    volume?: number;
    type?: string;
  };
  priority?: Priority;
  notes?: string;
}

