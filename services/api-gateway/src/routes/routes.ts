import { Router } from 'express';
import { proxyRequest } from '../middleware/proxy';
import { optionalAuth } from '../middleware/auth';
import { redisRateLimit } from '../middleware/rateLimit';

const router = Router();

/**
 * @swagger
 * /api/routes:
 *   get:
 *     summary: Получить маршруты
 *     description: Возвращает список сохраненных маршрутов
 *     tags: [Routes]
 *     security:
 *       - ApiKeyAuth: []
 *     responses:
 *       200:
 *         description: Список маршрутов
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Route'
 */
router.get('/', optionalAuth, redisRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'ROUTING');
});

/**
 * @swagger
 * /api/routes/calculate:
 *   post:
 *     summary: Рассчитать маршрут
 *     description: Рассчитывает маршрут между двумя точками через OSRM
 *     tags: [Routes]
 *     security:
 *       - ApiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - from
 *               - to
 *             properties:
 *               from:
 *                 type: array
 *                 items:
 *                   type: number
 *                 minItems: 2
 *                 maxItems: 2
 *                 description: Координаты начальной точки [долгота, широта]
 *                 example: [37.6173, 55.7558]
 *               to:
 *                 type: array
 *                 items:
 *                   type: number
 *                 minItems: 2
 *                 maxItems: 2
 *                 description: Координаты конечной точки [долгота, широта]
 *                 example: [37.6173, 55.7558]
 *               via:
 *                 type: array
 *                 items:
 *                   type: array
 *                   items:
 *                     type: number
 *                 description: Промежуточные точки маршрута
 *     responses:
 *       200:
 *         description: Рассчитанный маршрут
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Route'
 *       400:
 *         description: Неверные данные запроса
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Ошибка расчета маршрута
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/calculate', optionalAuth, redisRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'ROUTING', '/calculate');
});

export default router;

