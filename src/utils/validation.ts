/**
 * Валидация адреса
 */
export function validateAddress(address: string): boolean {
  return address.trim().length > 3;
}

/**
 * Валидация времени в формате HH:mm
 */
export function validateTime(time: string): boolean {
  const timeRegex = /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/;
  return timeRegex.test(time);
}

/**
 * Валидация временного окна (начало должно быть раньше конца)
 */
export function validateTimeWindow(start: string, end: string): boolean {
  if (!validateTime(start) || !validateTime(end)) {
    return false;
  }
  
  const [startHours, startMinutes] = start.split(':').map(Number);
  const [endHours, endMinutes] = end.split(':').map(Number);
  
  const startTotal = startHours * 60 + startMinutes;
  const endTotal = endHours * 60 + endMinutes;
  
  return startTotal < endTotal;
}

/**
 * Валидация веса (должен быть положительным числом)
 */
export function validateWeight(weight: number): boolean {
  return weight >= 0 && weight < 100000; // Максимум 100 тонн
}

/**
 * Валидация объема (должен быть положительным числом)
 */
export function validateVolume(volume: number): boolean {
  return volume >= 0 && volume < 1000; // Максимум 1000 м³
}

/**
 * Валидация координат
 */
export function validateCoordinates(coordinates: [number, number]): boolean {
  const [lat, lng] = coordinates;
  // Примерные границы Москвы
  return lat >= 55.5 && lat <= 56.0 && lng >= 37.3 && lng <= 37.9;
}



