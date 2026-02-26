import { DeliveryPoint, Vehicle, OptimizationSettings } from '@/types';

/**
 * Модуль черновских аппроксимаций для оптимизации маршрутов
 * Основан на методе из статьи: "Chernoff Approximations of the Solution of Linear ODE with Variable Coefficients"
 * (Ремизов И.Д., 2025)
 */

/**
 * Интерфейс состояния маршрута для эволюции
 */
export interface RouteEvolutionState {
  vehicleId: string;
  points: string[];
  currentLoad: number;
  currentVolume: number;
  arrivalTimes: number[];
  totalDistance: number;
  totalTime: number;
  position: [number, number]; // текущая позиция [lat, lng]
  velocity: number; // текущая скорость км/ч
}

/**
 * Переменные коэффициенты для дифференциального оператора
 * Моделируют зависимость скорости от времени, загрузки, дорожных условий
 */
export interface VariableCoefficients {
  /**
   * Базовая скорость как функция времени (час дня)
   */
  baseSpeed: (hour: number) => number;
  
  /**
   * Коэффициент влияния загрузки на скорость
   */
  loadFactor: (load: number, maxLoad: number) => number;
  
  /**
   * Коэффициент дорожных условий (пробки, погода)
   */
  trafficFactor: (hour: number, dayOfWeek: number) => number;
  
  /**
   * Коэффициент износа/усталости водителя
   */
  fatigueFactor: (workTime: number) => number;
}

/**
 * Контекст оптимизации для адаптивных весов
 */
export interface OptimizationContext {
  currentHour: number;
  currentDay: number;
  totalLoad: number;
  routeCount: number;
  avgPriority: number;
  totalDistance: number;
  totalTime: number;
}

/**
 * Оператор сдвига для черновской аппроксимации
 * Моделирует движение транспорта как сдвиг в пространстве состояний
 * 
 * Основан на операторе сдвига из статьи, который используется для аппроксимации
 * оператора эволюции e^{tL} через [C(t/n)]^n
 */
export function shiftOperator(
  state: RouteEvolutionState,
  timeStep: number, // шаг времени в минутах
  coefficients: VariableCoefficients,
  vehicle: Vehicle,
  _points: DeliveryPoint[],
  _settings: OptimizationSettings
): RouteEvolutionState {
  const currentHour = (state.totalTime / 60) % 24;
  const currentDay = Math.floor(state.totalTime / (24 * 60));
  
  // Вычисляем переменные коэффициенты
  const baseSpeed = coefficients.baseSpeed(currentHour);
  const loadImpact = coefficients.loadFactor(state.currentLoad, vehicle.capacity);
  const trafficImpact = coefficients.trafficFactor(currentHour, currentDay);
  const fatigueImpact = coefficients.fatigueFactor(state.totalTime / 60);
  
  // Эффективная скорость с учетом всех факторов
  const effectiveSpeed = baseSpeed * loadImpact * trafficImpact * fatigueImpact;
  
  // Обновляем позицию (упрощенная модель - движение по прямой)
  // В реальности это должно учитывать реальный маршрут
  const distanceStep = (effectiveSpeed / 60) * timeStep; // км
  
  // Обновляем состояние
  const newState: RouteEvolutionState = {
    ...state,
    totalTime: state.totalTime + timeStep,
    totalDistance: state.totalDistance + distanceStep,
    velocity: effectiveSpeed,
  };
  
  return newState;
}

/**
 * Черновская аппроксимация оператора эволюции
 * 
 * Теорема: e^{tL} ≈ [C(t/n)]^n, где C - функция Чернова (оператор сдвига)
 * 
 * @param initialState - начальное состояние маршрута
 * @param timeHorizon - временной горизонт в минутах
 * @param n - количество итераций аппроксимации (больше n = выше точность)
 * @param coefficients - переменные коэффициенты оператора
 */
/**
 * Адаптивное количество итераций на основе временного горизонта
 */
function getAdaptiveIterations(timeHorizon: number): number {
  // Для малых временных горизонтов - меньше итераций
  // Для больших - больше, но с ограничением
  if (timeHorizon < 10) return Math.max(3, Math.floor(timeHorizon / 2));
  if (timeHorizon < 60) return Math.max(5, Math.floor(timeHorizon / 5));
  // Для больших горизонтов используем логарифмическую шкалу
  return Math.min(20, Math.max(10, Math.floor(Math.log(timeHorizon + 1) * 5)));
}

export function chernoffApproximation(
  initialState: RouteEvolutionState,
  timeHorizon: number,
  n: number | null, // null = автоматический выбор
  coefficients: VariableCoefficients,
  vehicle: Vehicle,
  points: DeliveryPoint[],
  settings: OptimizationSettings
): RouteEvolutionState {
  // Адаптивный выбор количества итераций если не указано
  const iterations = n ?? getAdaptiveIterations(timeHorizon);
  const timeStep = timeHorizon / iterations;
  let currentState = initialState;
  
  // Применяем оператор сдвига n раз: [C(t/n)]^n
  // Используем улучшенный метод: накапливаем изменения более точно
  for (let i = 0; i < iterations; i++) {
    const prevState = currentState;
    currentState = shiftOperator(
      currentState,
      timeStep,
      coefficients,
      vehicle,
      points,
      settings
    );
    
    // Проверка на численную стабильность (предотвращение расходимости)
    if (!isFinite(currentState.totalDistance) || !isFinite(currentState.totalTime)) {
      // Если произошла расходимость, возвращаем предыдущее состояние
      return prevState;
    }
  }
  
  return currentState;
}

/**
 * Вычисление резольвенты через преобразование Лапласа
 * 
 * Формула: (λI - L)^{-1} = ∫₀^∞ e^{-λt} e^{tL} dt
 * 
 * Используем численное интегрирование с черновскими аппроксимациями
 */
/**
 * Улучшенное численное интегрирование методом Симпсона
 * Более точное чем метод прямоугольников при том же количестве точек
 */
function simpsonIntegration(
  f: (t: number) => RouteEvolutionState,
  a: number,
  b: number,
  n: number
): RouteEvolutionState {
  if (n % 2 !== 0) n++; // n должно быть четным для метода Симпсона
  
  const h = (b - a) / n;
  let sum = {
    totalDistance: 0,
    totalTime: 0,
    velocity: 0,
  };
  
  // Первая и последняя точки с весом 1
  const f0 = f(a);
  const fn = f(b);
  sum.totalDistance = f0.totalDistance + fn.totalDistance;
  sum.totalTime = f0.totalTime + fn.totalTime;
  sum.velocity = f0.velocity + fn.velocity;
  
  // Промежуточные точки
  for (let i = 1; i < n; i++) {
    const t = a + i * h;
    const fi = f(t);
    const weight = i % 2 === 0 ? 2 : 4; // четные - вес 2, нечетные - вес 4
    
    sum.totalDistance += fi.totalDistance * weight;
    sum.totalTime += fi.totalTime * weight;
    sum.velocity += fi.velocity * weight;
  }
  
  // Умножаем на h/3 (формула Симпсона)
  const multiplier = h / 3;
  return {
    ...f0,
    totalDistance: sum.totalDistance * multiplier,
    totalTime: sum.totalTime * multiplier,
    velocity: sum.velocity * multiplier,
  };
}

export function computeResolvent(
  initialState: RouteEvolutionState,
  lambda: number, // параметр резольвенты
  maxTime: number, // максимальное время интегрирования
  coefficients: VariableCoefficients,
  vehicle: Vehicle,
  points: DeliveryPoint[],
  settings: OptimizationSettings,
  n: number = 8 // меньше точек, но метод Симпсона точнее
): RouteEvolutionState {
  // Используем метод Симпсона для более точного интегрирования
  // ∫₀^∞ e^{-λt} e^{tL} dt ≈ ∫₀^T e^{-λt} e^{tL} dt (обрезаем на T)
  
  const f = (t: number): RouteEvolutionState => {
    const weight = Math.exp(-lambda * t);
    const evolvedState = chernoffApproximation(
      initialState,
      t,
      null, // автоматический выбор итераций
      coefficients,
      vehicle,
      points,
      settings
    );
    
    return {
      ...evolvedState,
      totalDistance: evolvedState.totalDistance * weight,
      totalTime: evolvedState.totalTime * weight,
      velocity: evolvedState.velocity * weight,
    };
  };
  
  return simpsonIntegration(f, 0, maxTime, n);
}

/**
 * Быстрая аппроксимация стоимости через метод Чернова
 * Используется для предварительной фильтрации кандидатов в LNS
 * 
 * Идея: оператор стоимости можно представить как генератор полугруппы,
 * тогда стоимость = резольвента оператора стоимости
 */
export function approximateCostWithChernoff(
  routeState: RouteEvolutionState,
  settings: OptimizationSettings,
  points: DeliveryPoint[],
  vehicles: Vehicle[],
  n: number | null = null // null = автоматический выбор для баланса скорость/точность
): number {
  // Адаптивный выбор количества итераций
  const iterations = n ?? Math.min(4, Math.max(2, Math.floor(routeState.points.length / 5)));
  const vehicle = vehicles.find(v => v.id === routeState.vehicleId);
  if (!vehicle) return Infinity;
  
  // Оператор стоимости как генератор полугруппы
  // Применяем "малый шаг" оператора стоимости n раз
  let currentState = routeState;
  const stepSize = 1.0 / iterations;
  
  // Создаем переменные коэффициенты на основе текущего состояния
  const coefficients: VariableCoefficients = {
    baseSpeed: (hour) => {
      // Утро: медленнее, день: быстрее, вечер: медленнее
      if (hour >= 7 && hour <= 9) return 35; // утренние пробки
      if (hour >= 17 && hour <= 19) return 30; // вечерние пробки
      return 50; // нормальная скорость
    },
    loadFactor: (load, maxLoad) => {
      // При полной загрузке теряем 15% скорости
      return 1 - 0.15 * (load / maxLoad);
    },
    trafficFactor: (hour, day) => {
      // Выходные менее загружены
      if (day === 0 || day === 6) return 1.0;
      // Будни: пиковые часы
      if ((hour >= 7 && hour <= 9) || (hour >= 17 && hour <= 19)) return 0.7;
      return 0.9;
    },
    fatigueFactor: (workTime) => {
      // После 6 часов работы скорость падает
      if (workTime > 6) return 1 - 0.1 * ((workTime - 6) / 2);
      return 1.0;
    },
  };
  
  // Черновская аппроксимация: [C(1/n)]^n
  for (let i = 0; i < iterations; i++) {
    currentState = shiftOperator(
      currentState,
      stepSize,
      coefficients,
      vehicle,
      points,
      settings
    );
  }
  
  // Оценка стоимости на основе эволюции состояния
  const distanceCost = currentState.totalDistance * 0.3;
  const timeCost = (currentState.totalTime / 60) * 0.3;
  const loadPenalty = currentState.currentLoad > vehicle.capacity 
    ? (currentState.currentLoad - vehicle.capacity) * 1000 
    : 0;
  
  return distanceCost + timeCost + loadPenalty;
}

/**
 * Вычисление адаптивных весов через черновскую аппроксимацию
 * 
 * Веса вычисляются как решение "упрощенного" операторного уравнения
 * через метод Чернова
 */
export function computeAdaptiveWeights(
  context: OptimizationContext,
  baseWeights: { w1: number; w2: number; w3: number; w4: number }
): { w1: number; w2: number; w3: number; w4: number } {
  // Используем context для вычисления адаптивных весов
  // Используем метод Чернова для аппроксимации оптимальных весов
  // как функции от контекста
  
  const timeOfDayFactor = Math.sin((context.currentHour - 6) * Math.PI / 12);
  // Нормализуем в диапазон [0, 1]
  const normalizedTimeFactor = (timeOfDayFactor + 1) / 2;
  
  const loadFactor = Math.min(context.totalLoad / 10000, 1);
  const routeBalanceFactor = context.routeCount > 1 
    ? 1 / (1 + Math.abs(context.routeCount - 3)) 
    : 1;
  
  // Аппроксимация через "оператор весов"
  // Применяем оператор сдвига к базовым весам с учетом контекста
  const n = 3; // количество итераций аппроксимации
  
  let w1 = baseWeights.w1;
  let w2 = baseWeights.w2;
  let w3 = baseWeights.w3;
  let w4 = baseWeights.w4;
  
  // Итеративное уточнение весов через черновскую аппроксимацию
  for (let i = 0; i < n; i++) {
    const step = 1.0 / n;
    
    // Оператор адаптации весов
    const deltaW1 = step * (1 + 0.3 * (1 - normalizedTimeFactor)) - step * w1;
    const deltaW2 = step * (1 + 0.3 * normalizedTimeFactor) - step * w2;
    const deltaW3 = step * (1 + 0.5 * loadFactor * routeBalanceFactor) - step * w3;
    const deltaW4 = step * 1.0 - step * w4; // штрафы всегда важны
    
    w1 += deltaW1;
    w2 += deltaW2;
    w3 += deltaW3;
    w4 += deltaW4;
  }
  
  // Нормализуем веса
  const sum = w1 + w2 + w3 + w4;
  return {
    w1: w1 / sum * (baseWeights.w1 + baseWeights.w2 + baseWeights.w3 + baseWeights.w4),
    w2: w2 / sum * (baseWeights.w1 + baseWeights.w2 + baseWeights.w3 + baseWeights.w4),
    w3: w3 / sum * (baseWeights.w1 + baseWeights.w2 + baseWeights.w3 + baseWeights.w4),
    w4: w4 / sum * (baseWeights.w1 + baseWeights.w2 + baseWeights.w3 + baseWeights.w4),
  };
}

/**
 * Создание переменных коэффициентов на основе настроек и контекста
 */
export function createVariableCoefficients(
  settings: OptimizationSettings,
  _context: OptimizationContext // Используется для будущих расширений
): VariableCoefficients {
  // context может использоваться для более точных коэффициентов в будущем
  return {
    baseSpeed: (hour: number) => {
      if (!settings.considerTraffic) return 50;
      
      // Учет времени суток
      if (hour >= 7 && hour <= 9) return 35; // утренние пробки
      if (hour >= 17 && hour <= 19) return 30; // вечерние пробки
      if (hour >= 22 || hour <= 6) return 60; // ночное время
      return 50; // нормальная скорость
    },
    
    loadFactor: (load: number, maxLoad: number) => {
      if (!settings.considerWeightVolume) return 1.0;
      // При полной загрузке теряем 15% скорости
      return Math.max(0.85, 1 - 0.15 * (load / maxLoad));
    },
    
    trafficFactor: (hour: number, dayOfWeek: number) => {
      if (!settings.considerTraffic) return 1.0;
      
      // Выходные менее загружены
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        if (hour >= 10 && hour <= 20) return 0.95;
        return 1.0;
      }
      
      // Будни: пиковые часы
      if ((hour >= 7 && hour <= 9) || (hour >= 17 && hour <= 19)) return 0.7;
      if (hour >= 10 && hour <= 16) return 0.9;
      return 1.0;
    },
    
    fatigueFactor: (workTime: number) => {
      if (!settings.allowBreaks) {
        // После 6 часов работы скорость падает
        if (workTime > 6) return Math.max(0.8, 1 - 0.1 * ((workTime - 6) / 2));
      }
      return 1.0;
    },
  };
}

/**
 * Конвертация RouteState в RouteEvolutionState
 */
export function toRouteEvolutionState(
  routeState: { vehicleId: string; points: string[]; currentLoad: number; currentVolume: number; arrivalTimes: number[]; totalDistance: number; totalTime: number },
  points: DeliveryPoint[],
  currentPositionIndex: number = 0
): RouteEvolutionState {
  const currentPointId = routeState.points[currentPositionIndex] || routeState.points[0];
  const currentPoint = points.find(p => p.id === currentPointId);
  
  return {
    ...routeState,
    position: currentPoint?.coordinates || [0, 0],
    velocity: 50, // начальная скорость
  };
}

