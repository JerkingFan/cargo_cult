export type VehicleType = 'car' | 'van' | 'truck';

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

export interface VehicleDb {
  id: string;
  name: string;
  type: VehicleType;
  capacity: number;
  volume: number;
  fuel_consumption: number;
  cost_per_hour: number;
  driver?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateVehicleDto {
  name: string;
  type: VehicleType;
  capacity: number;
  volume: number;
  fuelConsumption: number;
  costPerHour: number;
  driver?: string;
  isActive?: boolean;
}

export interface UpdateVehicleDto {
  name?: string;
  type?: VehicleType;
  capacity?: number;
  volume?: number;
  fuelConsumption?: number;
  costPerHour?: number;
  driver?: string;
  isActive?: boolean;
}

