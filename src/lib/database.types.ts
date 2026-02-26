/**
 * Типы для таблиц Supabase
 * Эти типы должны соответствовать структуре таблиц в вашей БД
 */

export interface Database {
  public: {
    Tables: {
      delivery_points: {
        Row: {
          id: string;
          type: 'depot' | 'pickup' | 'delivery';
          address: string;
          coordinates: [number, number]; // JSONB в БД
          time_window_start: string; // HH:mm
          time_window_end: string; // HH:mm
          cargo_weight: number;
          cargo_volume: number;
          cargo_type: string | null;
          priority: 'low' | 'medium' | 'high';
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          type: 'depot' | 'pickup' | 'delivery';
          address: string;
          coordinates: [number, number];
          time_window_start: string;
          time_window_end: string;
          cargo_weight: number;
          cargo_volume: number;
          cargo_type?: string | null;
          priority: 'low' | 'medium' | 'high';
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          type?: 'depot' | 'pickup' | 'delivery';
          address?: string;
          coordinates?: [number, number];
          time_window_start?: string;
          time_window_end?: string;
          cargo_weight?: number;
          cargo_volume?: number;
          cargo_type?: string | null;
          priority?: 'low' | 'medium' | 'high';
          notes?: string | null;
          updated_at?: string;
        };
      };
      vehicles: {
        Row: {
          id: string;
          name: string;
          type: 'car' | 'van' | 'truck';
          capacity: number;
          volume: number;
          fuel_consumption: number;
          cost_per_hour: number;
          driver: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          type: 'car' | 'van' | 'truck';
          capacity: number;
          volume: number;
          fuel_consumption: number;
          cost_per_hour: number;
          driver?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          type?: 'car' | 'van' | 'truck';
          capacity?: number;
          volume?: number;
          fuel_consumption?: number;
          cost_per_hour?: number;
          driver?: string | null;
          is_active?: boolean;
          updated_at?: string;
        };
      };
      optimization_settings: {
        Row: {
          id: string;
          user_id?: string | null;
          minimize_distance: boolean;
          minimize_time: boolean;
          consider_traffic: boolean;
          traffic_mode: 'now' | 'scheduled';
          strict_time_windows: boolean;
          balance_load: boolean;
          consider_weight_volume: boolean;
          allow_breaks: boolean;
          max_route_length: number;
          max_driver_time: number;
          max_idle_time: number;
          loading_time: number;
          time_buffer: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          minimize_distance?: boolean;
          minimize_time?: boolean;
          consider_traffic?: boolean;
          traffic_mode?: 'now' | 'scheduled';
          strict_time_windows?: boolean;
          balance_load?: boolean;
          consider_weight_volume?: boolean;
          allow_breaks?: boolean;
          max_route_length?: number;
          max_driver_time?: number;
          max_idle_time?: number;
          loading_time?: number;
          time_buffer?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          minimize_distance?: boolean;
          minimize_time?: boolean;
          consider_traffic?: boolean;
          traffic_mode?: 'now' | 'scheduled';
          strict_time_windows?: boolean;
          balance_load?: boolean;
          consider_weight_volume?: boolean;
          allow_breaks?: boolean;
          max_route_length?: number;
          max_driver_time?: number;
          max_idle_time?: number;
          loading_time?: number;
          time_buffer?: number;
          updated_at?: string;
        };
      };
    };
  };
}



