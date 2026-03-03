import { get, post, put, del } from '@/lib/api-client';
import { DeliveryPoint } from '@/types';

/**
 * Получить все точки доставки
 */
export async function getDeliveryPoints(): Promise<DeliveryPoint[]> {
  try {
    const response = await get<DeliveryPoint[]>('/api/delivery-points');
    return Array.isArray(response) ? response : [];
  } catch (error: any) {
    // При таймауте или сетевых ошибках возвращаем пустой массив
    if (error?.status === 408 || error?.message?.includes('timeout') || error?.message?.includes('Network error')) {
      console.warn('API недоступен, возвращаем пустой список точек доставки');
      return [];
    }
    console.error('Error fetching delivery points:', error);
    throw error;
  }
}

/**
 * Создать точку доставки
 */
export async function createDeliveryPoint(
  point: Omit<DeliveryPoint, 'id'>
): Promise<DeliveryPoint> {
  try {
    const response = await post<DeliveryPoint>('/api/delivery-points', point);
    return response as DeliveryPoint;
  } catch (error) {
    console.error('Error creating delivery point:', error);
    throw error;
  }
}

/**
 * Обновить точку доставки
 */
export async function updateDeliveryPoint(
  id: string,
  updates: Partial<DeliveryPoint>
): Promise<DeliveryPoint> {
  try {
    const response = await put<DeliveryPoint>(`/api/delivery-points/${id}`, updates);
    return response as DeliveryPoint;
  } catch (error) {
    console.error('Error updating delivery point:', error);
    throw error;
  }
}

/**
 * Удалить точку доставки
 */
export async function deleteDeliveryPoint(id: string): Promise<void> {
  try {
    await del(`/api/delivery-points/${id}`);
  } catch (error) {
    console.error('Error deleting delivery point:', error);
    throw error;
  }
}

/**
 * Удалить несколько точек доставки
 */
export async function deleteDeliveryPoints(ids: string[]): Promise<void> {
  try {
    // Удаляем по одной, так как API Gateway может не поддерживать массовое удаление
    await Promise.all(ids.map(id => deleteDeliveryPoint(id)));
  } catch (error) {
    console.error('Error deleting delivery points:', error);
    throw error;
  }
}

/**
 * Массовое создание точек доставки
 */
export async function createDeliveryPointsBatch(
  points: Omit<DeliveryPoint, 'id'>[]
): Promise<DeliveryPoint[]> {
  try {
    // Создаем по одной, так как API Gateway может не поддерживать массовое создание
    const results = await Promise.all(
      points.map(point => createDeliveryPoint(point))
    );
    return results;
  } catch (error) {
    console.error('Error creating delivery points batch:', error);
    throw error;
  }
}



