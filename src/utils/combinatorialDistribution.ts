import { DeliveryPoint, Vehicle } from '@/types';

/**
 * Математическое комбинаторное ядро для сбалансированного распределения точек между водителями
 * Использует k-means кластеризацию и комбинаторную оптимизацию для балансировки
 */

/**
 * Интерфейс для кластера точек
 */
interface PointCluster {
  centroid: [number, number]; // [lat, lng]
  points: DeliveryPoint[];
  totalDistance: number; // суммарное расстояние между точками в кластере
  totalLoad: number;
  totalVolume: number;
}

/**
 * Интерфейс для распределения
 */
interface Distribution {
  vehicleId: string;
  cluster: PointCluster;
  score: number; // оценка качества распределения (меньше = лучше)
}

/**
 * Вычисление расстояния между двумя точками (гаверсинус)
 */
function calculateDistance(
  coord1: [number, number],
  coord2: [number, number]
): number {
  const R = 6371; // радиус Земли в км
  const dLat = (coord2[0] - coord1[0]) * Math.PI / 180;
  const dLon = (coord2[1] - coord1[1]) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(coord1[0] * Math.PI / 180) *
    Math.cos(coord2[0] * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Вычисление центроида кластера (средняя точка)
 */
function calculateCentroid(points: DeliveryPoint[]): [number, number] {
  if (points.length === 0) return [0, 0];
  
  const sumLat = points.reduce((sum, p) => sum + p.coordinates[0], 0);
  const sumLng = points.reduce((sum, p) => sum + p.coordinates[1], 0);
  
  return [sumLat / points.length, sumLng / points.length];
}

/**
 * Вычисление суммарного расстояния между точками в кластере
 * (мера компактности кластера)
 */
function calculateClusterCompactness(points: DeliveryPoint[]): number {
  if (points.length <= 1) return 0;
  
  let totalDistance = 0;
  const centroid = calculateCentroid(points);
  
  // Сумма расстояний от каждой точки до центроида
  for (const point of points) {
    totalDistance += calculateDistance(centroid, point.coordinates);
  }
  
  // Также учитываем расстояния между точками
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      totalDistance += calculateDistance(points[i].coordinates, points[j].coordinates);
    }
  }
  
  return totalDistance;
}

/**
 * K-means кластеризация точек по количеству водителей
 * Распределяет точки на k кластеров (k = количество водителей)
 */
function kMeansClustering(
  points: DeliveryPoint[],
  k: number,
  maxIterations: number = 50
): PointCluster[] {
  if (points.length === 0 || k === 0) return [];
  if (k >= points.length) {
    // Если водителей больше или равно точкам, каждая точка - отдельный кластер
    return points.map(p => ({
      centroid: p.coordinates,
      points: [p],
      totalDistance: 0,
      totalLoad: p.cargo.weight,
      totalVolume: p.cargo.volume,
    }));
  }
  
  // Инициализация: выбираем k случайных точек как начальные центроиды
  const centroids: [number, number][] = [];
  const usedIndices = new Set<number>();
  
  // Выбираем k точек, максимально удаленных друг от друга
  // Первая точка - случайная
  let firstIndex = Math.floor(Math.random() * points.length);
  centroids.push(points[firstIndex].coordinates);
  usedIndices.add(firstIndex);
  
  // Остальные k-1 точек выбираем как наиболее удаленные от уже выбранных
  for (let i = 1; i < k; i++) {
    let maxMinDistance = -1;
    let bestIndex = -1;
    
    for (let j = 0; j < points.length; j++) {
      if (usedIndices.has(j)) continue;
      
      // Находим минимальное расстояние до уже выбранных центроидов
      let minDistance = Infinity;
      for (const centroid of centroids) {
        const dist = calculateDistance(centroid, points[j].coordinates);
        minDistance = Math.min(minDistance, dist);
      }
      
      // Выбираем точку с максимальным минимальным расстоянием
      if (minDistance > maxMinDistance) {
        maxMinDistance = minDistance;
        bestIndex = j;
      }
    }
    
    if (bestIndex >= 0) {
      centroids.push(points[bestIndex].coordinates);
      usedIndices.add(bestIndex);
    }
  }
  
  // Итеративное улучшение кластеров
  let clusters: PointCluster[] = [];
  
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    // Назначаем точки ближайшим центроидам
    const newClusters: PointCluster[] = centroids.map(centroid => ({
      centroid,
      points: [],
      totalDistance: 0,
      totalLoad: 0,
      totalVolume: 0,
    }));
    
    for (const point of points) {
      let minDistance = Infinity;
      let nearestClusterIndex = 0;
      
      for (let i = 0; i < centroids.length; i++) {
        const distance = calculateDistance(centroids[i], point.coordinates);
        if (distance < minDistance) {
          minDistance = distance;
          nearestClusterIndex = i;
        }
      }
      
      newClusters[nearestClusterIndex].points.push(point);
      newClusters[nearestClusterIndex].totalLoad += point.cargo.weight;
      newClusters[nearestClusterIndex].totalVolume += point.cargo.volume;
    }
    
    // Удаляем пустые кластеры
    const nonEmptyClusters = newClusters.filter(c => c.points.length > 0);
    
    // Пересчитываем центроиды
    const newCentroids: [number, number][] = [];
    for (const cluster of nonEmptyClusters) {
      const newCentroid = calculateCentroid(cluster.points);
      newCentroids.push(newCentroid);
      cluster.centroid = newCentroid;
      cluster.totalDistance = calculateClusterCompactness(cluster.points);
    }
    
    // Проверка сходимости (если центроиды не изменились)
    let converged = true;
    if (centroids.length === newCentroids.length && centroids.length > 0) {
      for (let i = 0; i < centroids.length; i++) {
        if (i >= newCentroids.length) {
          converged = false;
          break;
        }
        const dist = calculateDistance(centroids[i], newCentroids[i]);
        if (dist > 0.001) { // порог сходимости ~100 метров
          converged = false;
          break;
        }
      }
    } else {
      converged = false;
    }
    
    centroids.length = 0;
    centroids.push(...newCentroids);
    clusters = nonEmptyClusters;
    
    if (converged) break;
  }
  
  return clusters;
}

/**
 * Балансировка кластеров по нагрузке
 * Перераспределяет точки между кластерами для балансировки
 */
function balanceClusters(
  clusters: PointCluster[],
  vehicles: Vehicle[],
  maxIterations: number = 20
): PointCluster[] {
  if (clusters.length === 0 || vehicles.length === 0) return clusters;
  
  const balancedClusters = clusters.map(c => ({
    ...c,
    points: [...c.points],
  }));
  
  // Вычисляем целевую нагрузку (среднюю)
  const totalLoad = balancedClusters.reduce((sum, c) => sum + c.totalLoad, 0);
  const totalVolume = balancedClusters.reduce((sum, c) => sum + c.totalVolume, 0);
  const totalPoints = balancedClusters.reduce((sum, c) => sum + c.points.length, 0);
  
  const targetLoad = totalLoad / balancedClusters.length;
  const targetVolume = totalVolume / balancedClusters.length;
  const targetPoints = totalPoints / balancedClusters.length;
  
  // Итеративное перераспределение
  for (let iter = 0; iter < maxIterations; iter++) {
    // Находим перегруженные и недогруженные кластеры
    const overloaded: number[] = [];
    const underloaded: number[] = [];
    
    for (let i = 0; i < balancedClusters.length; i++) {
      const cluster = balancedClusters[i];
      const loadRatio = cluster.totalLoad / targetLoad;
      const volumeRatio = cluster.totalVolume / targetVolume;
      const pointsRatio = cluster.points.length / targetPoints;
      
      // Кластер перегружен, если превышает целевую нагрузку на 20%
      if (loadRatio > 1.2 || volumeRatio > 1.2 || pointsRatio > 1.3) {
        overloaded.push(i);
      }
      // Кластер недогружен, если меньше целевой нагрузки на 20%
      else if (loadRatio < 0.8 || volumeRatio < 0.8 || pointsRatio < 0.7) {
        underloaded.push(i);
      }
    }
    
    if (overloaded.length === 0 || underloaded.length === 0) break;
    
    // Перераспределяем точки от перегруженных к недогруженным
    for (const overloadedIdx of overloaded) {
      const overloadedCluster = balancedClusters[overloadedIdx];
      
      // Сортируем точки по расстоянию до центроида недогруженных кластеров
      for (const underloadedIdx of underloaded) {
        const underloadedCluster = balancedClusters[underloadedIdx];
        
        // Находим точку, которую лучше всего переместить
        let bestPointIndex = -1;
        let bestScore = Infinity;
        
        for (let i = 0; i < overloadedCluster.points.length; i++) {
          const point = overloadedCluster.points[i];
          
          // Оценка: насколько лучше будет баланс после перемещения
          const newOverloadedLoad = overloadedCluster.totalLoad - point.cargo.weight;
          const newUnderloadedLoad = underloadedCluster.totalLoad + point.cargo.weight;
          
          const oldImbalance = Math.abs(overloadedCluster.totalLoad - targetLoad) +
                              Math.abs(underloadedCluster.totalLoad - targetLoad);
          const newImbalance = Math.abs(newOverloadedLoad - targetLoad) +
                              Math.abs(newUnderloadedLoad - targetLoad);
          
          const improvement = oldImbalance - newImbalance;
          
          // Также учитываем географическую близость
          const distanceToNewCentroid = calculateDistance(
            point.coordinates,
            underloadedCluster.centroid
          );
          
          const score = -improvement + distanceToNewCentroid * 0.1;
          
          if (score < bestScore) {
            bestScore = score;
            bestPointIndex = i;
          }
        }
        
        // Перемещаем лучшую точку
        if (bestPointIndex >= 0 && bestScore < 0) {
          const point = overloadedCluster.points.splice(bestPointIndex, 1)[0];
          underloadedCluster.points.push(point);
          
          // Обновляем метрики
          overloadedCluster.totalLoad -= point.cargo.weight;
          overloadedCluster.totalVolume -= point.cargo.volume;
          overloadedCluster.totalDistance = calculateClusterCompactness(overloadedCluster.points);
          overloadedCluster.centroid = calculateCentroid(overloadedCluster.points);
          
          underloadedCluster.totalLoad += point.cargo.weight;
          underloadedCluster.totalVolume += point.cargo.volume;
          underloadedCluster.totalDistance = calculateClusterCompactness(underloadedCluster.points);
          underloadedCluster.centroid = calculateCentroid(underloadedCluster.points);
          
          break; // Переместили одну точку, переходим к следующей итерации
        }
      }
    }
  }
  
  return balancedClusters;
}

/**
 * Комбинаторное распределение кластеров по водителям
 * Минимизирует дисперсию нагрузки между водителями
 */
function assignClustersToVehicles(
  clusters: PointCluster[],
  vehicles: Vehicle[]
): Distribution[] {
  if (clusters.length === 0 || vehicles.length === 0) return [];
  
  const distributions: Distribution[] = [];
  
  // Сортируем кластеры по убыванию нагрузки (сначала большие)
  const sortedClusters = [...clusters].sort((a, b) => {
    const scoreA = a.totalLoad + a.totalVolume + a.points.length * 10;
    const scoreB = b.totalLoad + b.totalVolume + b.points.length * 10;
    return scoreB - scoreA;
  });
  
  // Вычисляем текущую нагрузку каждого водителя
  const vehicleLoads = new Map<string, number>();
  vehicles.forEach(v => vehicleLoads.set(v.id, 0));
  
  // Жадный алгоритм: назначаем кластеры водителям с наименьшей текущей нагрузкой
  for (const cluster of sortedClusters) {
    // Находим водителя с наименьшей нагрузкой
    let bestVehicle: Vehicle | null = null;
    let minLoad = Infinity;
    
    for (const vehicle of vehicles) {
      if (!vehicle.isActive) continue;
      
      const currentLoad = vehicleLoads.get(vehicle.id) || 0;
      
      // Проверяем, что водитель может взять этот кластер
      if (currentLoad + cluster.totalLoad <= vehicle.capacity &&
          currentLoad + cluster.totalVolume <= vehicle.volume) {
        if (currentLoad < minLoad) {
          minLoad = currentLoad;
          bestVehicle = vehicle;
        }
      }
    }
    
    // Если не нашли подходящего водителя, берем любого с минимальной нагрузкой
    if (!bestVehicle) {
      for (const vehicle of vehicles) {
        if (!vehicle.isActive) continue;
        const currentLoad = vehicleLoads.get(vehicle.id) || 0;
        if (currentLoad < minLoad) {
          minLoad = currentLoad;
          bestVehicle = vehicle;
        }
      }
    }
    
    if (bestVehicle) {
      const currentLoad = vehicleLoads.get(bestVehicle.id) || 0;
      const newLoad = currentLoad + cluster.totalLoad + cluster.totalVolume;
      vehicleLoads.set(bestVehicle.id, newLoad);
      
      // Вычисляем оценку распределения (дисперсия нагрузки)
      const avgLoad = Array.from(vehicleLoads.values()).reduce((a, b) => a + b, 0) / vehicleLoads.size;
      const variance = Array.from(vehicleLoads.values()).reduce((sum, load) => {
        return sum + Math.pow(load - avgLoad, 2);
      }, 0) / vehicleLoads.size;
      
      distributions.push({
        vehicleId: bestVehicle.id,
        cluster,
        score: variance, // дисперсия нагрузки
      });
    }
  }
  
  return distributions;
}

/**
 * Основная функция комбинаторного распределения
 * Балансирует точки между водителями с учетом географической близости
 */
export function combinatorialDistribution(
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  _depot: DeliveryPoint
): Map<string, DeliveryPoint[]> {
  const activeVehicles = vehicles.filter(v => v.isActive);
  if (activeVehicles.length === 0 || points.length === 0) {
    return new Map();
  }
  
  const k = activeVehicles.length;
  
  // Шаг 1: K-means кластеризация
  const clusters = kMeansClustering(points, k, 30);
  
  // Шаг 2: Балансировка кластеров
  const balancedClusters = balanceClusters(clusters, activeVehicles, 25);
  
  // Шаг 3: Распределение кластеров по водителям
  const distributions = assignClustersToVehicles(balancedClusters, activeVehicles);
  
  // Шаг 4: Формируем результат
  const result = new Map<string, DeliveryPoint[]>();
  
  for (const dist of distributions) {
    if (!result.has(dist.vehicleId)) {
      result.set(dist.vehicleId, []);
    }
    result.get(dist.vehicleId)!.push(...dist.cluster.points);
  }
  
  // Проверяем, что все точки распределены
  const distributedPointIds = new Set<string>();
  for (const points of result.values()) {
    points.forEach(p => distributedPointIds.add(p.id));
  }
  
  // Добавляем непокрытые точки к водителю с наименьшей нагрузкой
  const uncoveredPoints = points.filter(p => !distributedPointIds.has(p.id));
  if (uncoveredPoints.length > 0) {
    // Находим водителя с наименьшей нагрузкой
    let minLoad = Infinity;
    let bestVehicleId = activeVehicles[0].id;
    
    for (const dist of distributions) {
      const currentPoints = result.get(dist.vehicleId) || [];
      const currentLoad = currentPoints.reduce((sum, p) => sum + p.cargo.weight, 0);
      if (currentLoad < minLoad) {
        minLoad = currentLoad;
        bestVehicleId = dist.vehicleId;
      }
    }
    
    // Добавляем непокрытые точки
    if (!result.has(bestVehicleId)) {
      result.set(bestVehicleId, []);
    }
    result.get(bestVehicleId)!.push(...uncoveredPoints);
  }
  
  return result;
}

/**
 * Вычисление метрик балансировки
 */
export function calculateBalanceMetrics(
  distribution: Map<string, DeliveryPoint[]>,
  vehicles: Vehicle[]
): {
  loadVariance: number;
  pointCountVariance: number;
  distanceVariance: number;
  isBalanced: boolean;
} {
  const loads: number[] = [];
  const pointCounts: number[] = [];
  const distances: number[] = [];
  
  for (const [vehicleId, points] of distribution.entries()) {
    const vehicle = vehicles.find(v => v.id === vehicleId);
    if (!vehicle) continue;
    
    const load = points.reduce((sum, p) => sum + p.cargo.weight, 0);
    const volume = points.reduce((sum, p) => sum + p.cargo.volume, 0);
    
    loads.push(load + volume);
    pointCounts.push(points.length);
    
    // Вычисляем суммарное расстояние между точками в кластере
    let totalDistance = 0;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        totalDistance += calculateDistance(points[i].coordinates, points[j].coordinates);
      }
    }
    distances.push(totalDistance);
  }
  
  const avgLoad = loads.reduce((a, b) => a + b, 0) / loads.length;
  const avgPoints = pointCounts.reduce((a, b) => a + b, 0) / pointCounts.length;
  const avgDistance = distances.reduce((a, b) => a + b, 0) / distances.length;
  
  const loadVariance = loads.reduce((sum, load) => sum + Math.pow(load - avgLoad, 2), 0) / loads.length;
  const pointCountVariance = pointCounts.reduce((sum, count) => sum + Math.pow(count - avgPoints, 2), 0) / pointCounts.length;
  const distanceVariance = distances.reduce((sum, dist) => sum + Math.pow(dist - avgDistance, 2), 0) / distances.length;
  
  // Считаем сбалансированным, если дисперсия не превышает 30% от среднего
  const isBalanced = 
    Math.sqrt(loadVariance) / avgLoad < 0.3 &&
    Math.sqrt(pointCountVariance) / avgPoints < 0.3 &&
    Math.sqrt(distanceVariance) / avgDistance < 0.5;
  
  return {
    loadVariance,
    pointCountVariance,
    distanceVariance,
    isBalanced,
  };
}

