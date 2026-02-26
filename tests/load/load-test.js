/**
 * Нагрузочное тестирование с использованием autocannon
 * 
 * Установка: npm install -g autocannon
 * Использование: node tests/load/load-test.js
 */

const autocannon = require('autocannon');
const { spawn } = require('child_process');

const API_GATEWAY_URL = process.env.API_GATEWAY_URL || 'http://localhost:3000';

// Тестовые данные
const testPoint = {
  type: 'delivery',
  address: 'Москва, Тестовая улица, 1',
  coordinates: [55.7558, 37.6173],
  timeWindow: { start: '09:00', end: '18:00' },
  cargo: { weight: 100, volume: 1 },
  priority: 'medium',
};

const testVehicle = {
  name: 'Тестовый грузовик',
  type: 'truck',
  capacity: 1000,
  volume: 10,
  fuelConsumption: 20,
  costPerHour: 500,
  isActive: true,
};

async function runLoadTest() {
  console.log('🚀 Запуск нагрузочного тестирования...\n');

  // Тест 1: Health Check
  console.log('📊 Тест 1: Health Check (100 запросов, 10 соединений)');
  const healthTest = await autocannon({
    url: `${API_GATEWAY_URL}/health`,
    connections: 10,
    duration: 10,
    amount: 100,
  });
  printResults('Health Check', healthTest);

  // Тест 2: GET Delivery Points
  console.log('\n📊 Тест 2: GET Delivery Points (50 запросов, 5 соединений)');
  const getPointsTest = await autocannon({
    url: `${API_GATEWAY_URL}/api/delivery-points`,
    connections: 5,
    duration: 10,
    amount: 50,
  });
  printResults('GET Delivery Points', getPointsTest);

  // Тест 3: POST Delivery Points
  console.log('\n📊 Тест 3: POST Delivery Points (30 запросов, 3 соединения)');
  const postPointsTest = await autocannon({
    url: `${API_GATEWAY_URL}/api/delivery-points`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(testPoint),
    connections: 3,
    duration: 10,
    amount: 30,
  });
  printResults('POST Delivery Points', postPointsTest);

  // Тест 4: GET Vehicles
  console.log('\n📊 Тест 4: GET Vehicles (50 запросов, 5 соединений)');
  const getVehiclesTest = await autocannon({
    url: `${API_GATEWAY_URL}/api/vehicles`,
    connections: 5,
    duration: 10,
    amount: 50,
  });
  printResults('GET Vehicles', getVehiclesTest);

  // Тест 5: Оптимизация (меньше запросов из-за сложности)
  console.log('\n📊 Тест 5: Route Optimization (10 запросов, 2 соединения)');
  const optimizationRequest = {
    points: [
      {
        id: 'depot-1',
        type: 'depot',
        address: 'База',
        coordinates: [55.7558, 37.6173],
        timeWindow: { start: '07:00', end: '20:00' },
        cargo: { weight: 0, volume: 0 },
        priority: 'low',
      },
      {
        id: 'point-1',
        type: 'delivery',
        address: 'Точка 1',
        coordinates: [55.7512, 37.6184],
        timeWindow: { start: '09:00', end: '12:00' },
        cargo: { weight: 100, volume: 1 },
        priority: 'high',
      },
    ],
    vehicles: [testVehicle],
    settings: {
      strategy: 'FAST',
      minimizeDistance: true,
      minimizeTime: false,
      strictTimeWindows: true,
      balanceLoad: true,
      considerWeightVolume: true,
      allowBreaks: false,
      maxRouteLength: 200,
      maxDriverTime: 8,
      maxIdleTime: 30,
      loadingTime: 15,
      timeBuffer: 10,
    },
  };

  const optimizationTest = await autocannon({
    url: `${API_GATEWAY_URL}/api/optimize`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(optimizationRequest),
    connections: 2,
    duration: 30,
    amount: 10,
  });
  printResults('Route Optimization', optimizationTest);

  console.log('\n✅ Нагрузочное тестирование завершено');
}

function printResults(name, results) {
  console.log(`\n${name} Results:`);
  console.log(`  Requests: ${results.requests.total} (${results.requests.average}/sec)`);
  console.log(`  Latency: ${results.latency.average}ms (min: ${results.latency.min}ms, max: ${results.latency.max}ms)`);
  console.log(`  Throughput: ${(results.throughput.total / 1024 / 1024).toFixed(2)} MB/s`);
  console.log(`  Errors: ${results.errors}`);
  console.log(`  Timeouts: ${results.timeouts}`);
}

// Запуск тестов
if (require.main === module) {
  runLoadTest().catch(console.error);
}

module.exports = { runLoadTest };

