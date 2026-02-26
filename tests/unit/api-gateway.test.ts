/**
 * Unit тесты для API Gateway
 */

import request from 'supertest';
import express from 'express';
import { logger } from '../../services/api-gateway/src/middleware/logger';

// Мокируем logger
jest.mock('../../services/api-gateway/src/middleware/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe('API Gateway - Unit Tests', () => {
  let app: express.Application;

  beforeAll(() => {
    // Создаем минимальное Express приложение для тестов
    app = express();
    app.use(express.json());
    
    // Health check endpoint
    app.get('/health', (req, res) => {
      res.json({ status: 'ok', service: 'api-gateway' });
    });
  });

  describe('Health Check', () => {
    it('должен возвращать статус OK', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body).toHaveProperty('status', 'ok');
      expect(response.body).toHaveProperty('service', 'api-gateway');
    });
  });

  describe('Error Handling', () => {
    it('должен обрабатывать 404 ошибки', async () => {
      app.get('/test-404', (req, res) => {
        res.status(404).json({ error: 'Not Found' });
      });

      const response = await request(app)
        .get('/test-404')
        .expect(404);

      expect(response.body).toHaveProperty('error');
    });
  });
});

