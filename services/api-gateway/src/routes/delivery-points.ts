import { Router } from 'express';
import { proxyRequest } from '../middleware/proxy';
import { authenticate, optionalAuth } from '../middleware/auth';
import { redisRateLimit, strictRateLimit } from '../middleware/rateLimit';

const router = Router();

/**
 * @swagger
 * /api/delivery-points:
 *   get:
 *     summary: Получить все точки доставки
 *     description: Возвращает список всех точек доставки
 *     tags: [Delivery Points]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 100
 *         description: Максимальное количество записей
 *       - in: query
 *         name: offset
 *         schema:
 *           type: integer
 *           default: 0
 *         description: Смещение для пагинации
 *     responses:
 *       200:
 *         description: Список точек доставки
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/DeliveryPoint'
 *       401:
 *         description: Не авторизован
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Внутренняя ошибка сервера
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/', optionalAuth, redisRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'DELIVERY_POINTS');
});

/**
 * @swagger
 * /api/delivery-points/{id}:
 *   get:
 *     summary: Получить точку доставки по ID
 *     description: Возвращает информацию о конкретной точке доставки
 *     tags: [Delivery Points]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Уникальный идентификатор точки доставки
 *     responses:
 *       200:
 *         description: Точка доставки
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DeliveryPoint'
 *       404:
 *         description: Точка доставки не найдена
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Внутренняя ошибка сервера
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/:id', optionalAuth, redisRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'DELIVERY_POINTS', `/${req.params.id}`);
});

/**
 * @swagger
 * /api/delivery-points:
 *   post:
 *     summary: Создать точку доставки
 *     description: Создает новую точку доставки
 *     tags: [Delivery Points]
 *     security:
 *       - ApiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/DeliveryPoint'
 *           examples:
 *             example1:
 *               value:
 *                 name: "Офис на Тверской"
 *                 address: "Тверская ул., 1"
 *                 latitude: 55.7558
 *                 longitude: 37.6173
 *                 timeWindowStart: "09:00"
 *                 timeWindowEnd: "18:00"
 *                 cargoWeight: 50.5
 *                 cargoVolume: 2.5
 *                 priority: 3
 *     responses:
 *       201:
 *         description: Точка доставки успешно создана
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DeliveryPoint'
 *       400:
 *         description: Неверные данные запроса
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Не авторизован
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Внутренняя ошибка сервера
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/', authenticate, strictRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'DELIVERY_POINTS');
});

/**
 * @swagger
 * /api/delivery-points/{id}:
 *   put:
 *     summary: Обновить точку доставки
 *     description: Обновляет информацию о точке доставки
 *     tags: [Delivery Points]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Уникальный идентификатор точки доставки
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/DeliveryPoint'
 *     responses:
 *       200:
 *         description: Точка доставки успешно обновлена
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DeliveryPoint'
 *       400:
 *         description: Неверные данные запроса
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Точка доставки не найдена
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Не авторизован
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.put('/:id', authenticate, strictRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'DELIVERY_POINTS', `/${req.params.id}`);
});

/**
 * @swagger
 * /api/delivery-points/{id}:
 *   delete:
 *     summary: Удалить точку доставки
 *     description: Удаляет точку доставки по ID
 *     tags: [Delivery Points]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Уникальный идентификатор точки доставки
 *     responses:
 *       200:
 *         description: Точка доставки успешно удалена
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: "Точка доставки удалена"
 *       404:
 *         description: Точка доставки не найдена
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Не авторизован
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.delete('/:id', authenticate, strictRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'DELIVERY_POINTS', `/${req.params.id}`);
});

export default router;

