import { get, post, put, del } from '@/lib/api-client';
import { Vehicle } from '@/types';

/**
 * Получить все транспортные средства
 */
export async function getVehicles(): Promise<Vehicle[]> {
  try {
    const response = await get<Vehicle[]>('/api/vehicles');
    return Array.isArray(response) ? response : [];
  } catch (error: any) {
    // При таймауте или сетевых ошибках возвращаем пустой массив
    if (error?.status === 408 || error?.message?.includes('timeout') || error?.message?.includes('Network error')) {
      console.warn('API недоступен, возвращаем пустой список транспортных средств');
      return [];
    }
    console.error('Error fetching vehicles:', error);
    throw error;
  }
}

/**
 * Создать транспортное средство
 */
export async function createVehicle(
  vehicle: Omit<Vehicle, 'id'>
): Promise<Vehicle> {
  try {
    const response = await post<Vehicle>('/api/vehicles', vehicle);
    return response as Vehicle;
  } catch (error) {
    console.error('Error creating vehicle:', error);
    throw error;
  }
}

/**
 * Обновить транспортное средство
 */
export async function updateVehicle(
  id: string,
  updates: Partial<Vehicle>
): Promise<Vehicle> {
  try {
    const response = await put<Vehicle>(`/api/vehicles/${id}`, updates);
    return response as Vehicle;
  } catch (error) {
    console.error('Error updating vehicle:', error);
    throw error;
  }
}

/**
 * Удалить транспортное средство
 */
export async function deleteVehicle(id: string): Promise<void> {
  try {
    await del(`/api/vehicles/${id}`);
  } catch (error) {
    console.error('Error deleting vehicle:', error);
    throw error;
  }
}



