import { Router } from 'express';
import { proxyRequest } from '../middleware/proxy';
import { authenticate, optionalAuth } from '../middleware/auth';
import { redisRateLimit, strictRateLimit } from '../middleware/rateLimit';

const router = Router();

/**
 * @swagger
 * /api/optimization:
 *   post:
 *     summary: Оптимизировать маршруты
 *     description: Оптимизирует маршруты доставки используя выбранный алгоритм
 *     tags: [Optimization]
 *     security:
 *       - ApiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/OptimizationRequest'
 *           examples:
 *             example1:
 *               value:
 *                 points:
 *                   - id: "1"
 *                     name: "Точка 1"
 *                     latitude: 55.7558
 *                     longitude: 37.6173
 *                 vehicles:
 *                   - id: "1"
 *                     name: "Грузовик"
 *                     capacityWeight: 1500
 *                 settings:
 *                   algorithm: "clarke-wright"
 *                   maxIterations: 1000
 *     responses:
 *       200:
 *         description: Оптимизированные маршруты (синхронный ответ)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/OptimizationResult'
 *       202:
 *         description: Задача принята в обработку (асинхронно)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 requestId:
 *                   type: string
 *                   description: ID запроса для отслеживания статуса
 *                 status:
 *                   type: string
 *                   example: "pending"
 *       400:
 *         description: Неверные данные запроса
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Ошибка оптимизации
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/', authenticate, strictRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'ROUTE_OPTIMIZATION');
});

/**
 * @swagger
 * /api/optimization/status/{requestId}:
 *   get:
 *     summary: Получить статус оптимизации
 *     description: Возвращает текущий статус задачи оптимизации по requestId
 *     tags: [Optimization]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: requestId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID запроса оптимизации
 *     responses:
 *       200:
 *         description: Статус задачи оптимизации
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/OptimizationResult'
 *       404:
 *         description: Задача не найдена
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/status/:requestId', optionalAuth, redisRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'ROUTE_OPTIMIZATION', `/status/${req.params.requestId}`);
});

export default router;

