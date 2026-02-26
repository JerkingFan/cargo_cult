/**
 * Утилиты для работы с координатами
 * (используется в геокодировании как fallback)
 */

// Генерация случайных координат в пределах Москвы
export function getRandomMoscowCoordinates(): [number, number] {
  const lat = 55.7 + (Math.random() * 0.2); // 55.7 - 55.9
  const lng = 37.5 + (Math.random() * 0.3); // 37.5 - 37.8
  return [lat, lng];
}

