import { getRandomMoscowCoordinates } from './mocks';

/**
 * Геокодирование адреса в координаты
 * В текущей реализации возвращает случайные координаты в Москве
 * TODO: Интегрировать реальное API геокодирования (Яндекс/Google)
 */
export async function geocodeAddress(_address: string): Promise<[number, number]> {
  // Моковая реализация - возвращает случайные координаты в Москве
  // Реальная реализация будет использовать API геокодирования
  
  // Для демонстрации: имитация задержки API
  await new Promise(resolve => setTimeout(resolve, 500));
  
  // В реальной версии здесь будет запрос к API:
  // const response = await fetch(`https://geocode-maps.yandex.ru/1.x/?apikey=...&geocode=${encodeURIComponent(address)}`);
  // const data = await response.json();
  // return parseCoordinates(data);
  
  return getRandomMoscowCoordinates();
}

/**
 * Обратное геокодирование: координаты -> адрес
 * TODO: Интегрировать реальное API обратного геокодирования
 */
export async function reverseGeocode(coordinates: [number, number]): Promise<string> {
  const [lat, lng] = coordinates;
  
  // Моковая реализация
  await new Promise(resolve => setTimeout(resolve, 300));
  
  // В реальной версии здесь будет запрос к API:
  // const response = await fetch(`https://geocode-maps.yandex.ru/1.x/?apikey=...&geocode=${lng},${lat}`);
  // const data = await response.json();
  // return parseAddress(data);
  
  return `Москва, координаты: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}



