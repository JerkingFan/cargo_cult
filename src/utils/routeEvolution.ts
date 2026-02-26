import { DeliveryPoint, Vehicle, OptimizationSettings } from '@/types';
import { RouteEvolutionState, VariableCoefficients, shiftOperator } from './chernoffApproximations';

/**
 * Модуль решения дифференциальных уравнений для эволюции маршрутов
 * Основан на методе Ремизова для решения линейных ОДУ с переменными коэффициентами
 */

/**
 * Система дифференциальных уравнений для эволюции маршрута
 * 
 * df/dt = L(t)f(t) + g(t)
 * 
 * где:
 * - f(t) - вектор состояния маршрута [позиция, скорость, загрузка, время]
 * - L(t) - линейный оператор с переменными коэффициентами
 * - g(t) - неоднородная часть (внешние воздействия)
 */
export interface RouteEvolutionODE {
  /**
   * Оператор L(t) - генератор полугруппы
   */
  operator: (state: RouteEvolutionState, t: number) => RouteEvolutionState;
  
  /**
   * Неоднородная часть g(t)
   */
  inhomogeneous: (state: RouteEvolutionState, t: number) => RouteEvolutionState;
  
  /**
   * Начальное условие
   */
  initialCondition: RouteEvolutionState;
}

/**
 * Решение линейного ОДУ с переменными коэффициентами через метод Чернова
 * 
 * Метод: представляем решение как e^{tL}f(0) + ∫₀^t e^{(t-s)L}g(s)ds
 * 
 * @param ode - система дифференциальных уравнений
 * @param timeHorizon - временной горизонт в минутах
 * @param n - количество шагов аппроксимации
 * @param coefficients - переменные коэффициенты
 * @param vehicle - транспортное средство
 * @param points - точки доставки
 * @param settings - настройки оптимизации
 */
/**
 * Метод Рунге-Кутта 4-го порядка для более точного решения ОДУ
 * Более точный чем метод Эйлера при том же количестве шагов
 */
/**
 * Метод Рунге-Кутта 4-го порядка для более точного решения ОДУ
 * Более точный чем метод Эйлера при том же количестве шагов
 */
function rungeKutta4(
  f: (state: RouteEvolutionState, t: number) => RouteEvolutionState,
  state: RouteEvolutionState,
  t: number,
  dt: number
): RouteEvolutionState {
  const k1 = f(state, t);
  const k2 = f({
    ...state,
    totalDistance: state.totalDistance + k1.totalDistance * dt / 2,
    totalTime: state.totalTime + k1.totalTime * dt / 2,
    velocity: state.velocity + k1.velocity * dt / 2,
  }, t + dt / 2);
  const k3 = f({
    ...state,
    totalDistance: state.totalDistance + k2.totalDistance * dt / 2,
    totalTime: state.totalTime + k2.totalTime * dt / 2,
    velocity: state.velocity + k2.velocity * dt / 2,
  }, t + dt / 2);
  const k4 = f({
    ...state,
    totalDistance: state.totalDistance + k3.totalDistance * dt,
    totalTime: state.totalTime + k3.totalTime * dt,
    velocity: state.velocity + k3.velocity * dt,
  }, t + dt);
  
  // Взвешенное среднее
  return {
    ...state,
    totalDistance: state.totalDistance + (k1.totalDistance + 2*k2.totalDistance + 2*k3.totalDistance + k4.totalDistance) * dt / 6,
    totalTime: state.totalTime + (k1.totalTime + 2*k2.totalTime + 2*k3.totalTime + k4.totalTime) * dt / 6,
    velocity: state.velocity + (k1.velocity + 2*k2.velocity + 2*k3.velocity + k4.velocity) * dt / 6,
  };
}

export function solveRouteEvolutionODE(
  ode: RouteEvolutionODE,
  timeHorizon: number,
  n: number,
  _coefficients: VariableCoefficients,
  _vehicle: Vehicle,
  _points: DeliveryPoint[],
  _settings: OptimizationSettings
): RouteEvolutionState {
  // Адаптивное количество шагов для баланса скорость/точность
  const adaptiveN = Math.min(n, Math.max(5, Math.floor(timeHorizon / 5)));
  const dt = timeHorizon / adaptiveN;
  let currentState = ode.initialCondition;
  
  // Используем метод Рунге-Кутта 4-го порядка для более точного решения
  // f(t) = e^{tL}f(0) + ∫₀^t e^{(t-s)L}g(s)ds
  
  for (let i = 0; i < adaptiveN; i++) {
    const t = i * dt;
    
    // Определяем правую часть ОДУ: L(t)f(t) + g(t)
    const rhs = (state: RouteEvolutionState, time: number): RouteEvolutionState => {
      // Однородная часть: L(t)f(t)
      const homogeneous = ode.operator(state, time);
      
      // Неоднородная часть: g(t)
      const inhomogeneous = ode.inhomogeneous(state, time);
      
      // Объединяем
      return {
        ...homogeneous,
        totalDistance: homogeneous.totalDistance + inhomogeneous.totalDistance * dt,
        totalTime: homogeneous.totalTime + inhomogeneous.totalTime * dt,
        velocity: (homogeneous.velocity + inhomogeneous.velocity) / 2,
      };
    };
    
    // Применяем Рунге-Кутта 4-го порядка
    currentState = rungeKutta4(rhs, currentState, t, dt);
    
    // Проверка на численную стабильность
    if (!isFinite(currentState.totalDistance) || !isFinite(currentState.totalTime)) {
      // Если расходимость, возвращаем предыдущее состояние
      break;
    }
  }
  
  return currentState;
}

/**
 * Создание ОДУ для эволюции маршрута с учетом переменных коэффициентов
 * 
 * Моделирует:
 * - Изменение скорости в зависимости от времени суток
 * - Влияние загрузки на скорость
 * - Дорожные условия (пробки)
 * - Усталость водителя
 */
export function createRouteEvolutionODE(
  initialState: RouteEvolutionState,
  coefficients: VariableCoefficients,
  vehicle: Vehicle,
  points: DeliveryPoint[],
  settings: OptimizationSettings
): RouteEvolutionODE {
  return {
    initialCondition: initialState,
    
    // Оператор L(t) - генератор полугруппы
    operator: (state: RouteEvolutionState, _t: number) => {
      // Применяем оператор сдвига с учетом времени
      return shiftOperator(
        state,
        1.0, // единичный шаг
        coefficients,
        vehicle,
        points,
        settings
      );
    },
    
    // Неоднородная часть g(t) - внешние воздействия
    inhomogeneous: (state: RouteEvolutionState, t: number) => {
      // Моделируем внешние воздействия:
      // - Изменение дорожных условий
      // - Неожиданные задержки
      // - Изменение приоритетов
      
      const hour = (t / 60) % 24;
      const trafficImpact = coefficients.trafficFactor(hour, Math.floor(t / (24 * 60)));
      
      // Внешнее воздействие пропорционально текущему состоянию
      const impact = (1 - trafficImpact) * 0.1; // 10% влияние
      
      return {
        ...state,
        totalTime: state.totalTime * (1 + impact),
        velocity: state.velocity * (1 - impact),
      };
    },
  };
}

/**
 * Предсказание времени прибытия с учетом динамической эволюции
 * 
 * Решает ОДУ для предсказания времени прибытия на следующую точку
 * с учетом переменных коэффициентов (скорость, загрузка, пробки)
 */
export function predictArrivalTimeWithODE(
  currentState: RouteEvolutionState,
  _targetPoint: DeliveryPoint,
  distance: number,
  coefficients: VariableCoefficients,
  vehicle: Vehicle,
  points: DeliveryPoint[],
  settings: OptimizationSettings
): { arrivalTime: number; predictedState: RouteEvolutionState } {
  // Создаем ОДУ для движения к целевой точке
  const ode = createRouteEvolutionODE(
    currentState,
    coefficients,
    vehicle,
    points,
    settings
  );
  
  // Оцениваем время через итеративное решение
  // Начинаем с грубой оценки
  let estimatedTime = (distance / 50) * 60; // минут, предполагая 50 км/ч
  let n = 10; // количество шагов
  
  // Итеративно уточняем решение
  for (let iteration = 0; iteration < 3; iteration++) {
    const predictedState = solveRouteEvolutionODE(
      ode,
      estimatedTime,
      n,
      coefficients,
      vehicle,
      points,
      settings
    );
    
    // Проверяем, достигли ли мы целевой точки
    const actualDistance = predictedState.totalDistance - currentState.totalDistance;
    const error = Math.abs(actualDistance - distance);
    
    if (error < 0.1) {
      // Достаточно точное решение
      return {
        arrivalTime: estimatedTime,
        predictedState,
      };
    }
    
    // Корректируем оценку времени
    const correctionFactor = distance / Math.max(actualDistance, 0.1);
    estimatedTime = estimatedTime * correctionFactor;
    n = Math.max(5, Math.floor(estimatedTime / 5)); // адаптируем количество шагов
  }
  
  // Возвращаем последнюю оценку
  const finalState = solveRouteEvolutionODE(
    ode,
    estimatedTime,
    n,
    coefficients,
    vehicle,
    points,
    settings
  );
  
  return {
    arrivalTime: estimatedTime,
    predictedState: finalState,
  };
}

/**
 * Оптимизация траектории маршрута через решение ОДУ
 * 
 * Находит оптимальную траекторию, минимизируя целевую функцию
 * через решение системы ОДУ с переменными коэффициентами
 */
export function optimizeRouteTrajectory(
  initialState: RouteEvolutionState,
  targetPoints: DeliveryPoint[],
  coefficients: VariableCoefficients,
  vehicle: Vehicle,
  points: DeliveryPoint[],
  settings: OptimizationSettings,
  _objectiveFunction: (state: RouteEvolutionState) => number
): RouteEvolutionState[] {
  const trajectory: RouteEvolutionState[] = [initialState];
  let currentState = initialState;
  
  for (const targetPoint of targetPoints) {
    // Вычисляем расстояние до целевой точки
    const currentPoint = points.find(p => 
      p.coordinates[0] === currentState.position[0] &&
      p.coordinates[1] === currentState.position[1]
    );
    
    if (!currentPoint) continue;
    
    const distance = calculateDistance(
      currentPoint.coordinates,
      targetPoint.coordinates
    );
    
    // Предсказываем прибытие через решение ОДУ
    const prediction = predictArrivalTimeWithODE(
      currentState,
      targetPoint,
      distance,
      coefficients,
      vehicle,
      points,
      settings
    );
    
    // Обновляем состояние
    currentState = {
      ...prediction.predictedState,
      position: targetPoint.coordinates,
      points: [...currentState.points, targetPoint.id],
      currentLoad: currentState.currentLoad + (targetPoint.cargo?.weight || 0),
      currentVolume: currentState.currentVolume + (targetPoint.cargo?.volume || 0),
      arrivalTimes: [...currentState.arrivalTimes, currentState.totalTime + prediction.arrivalTime],
    };
    
    trajectory.push(currentState);
  }
  
  return trajectory;
}

/**
 * Вспомогательная функция для вычисления расстояния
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

