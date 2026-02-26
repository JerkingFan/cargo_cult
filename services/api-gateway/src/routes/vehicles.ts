import { Router } from 'express';
import { proxyRequest } from '../middleware/proxy';
import { authenticate, optionalAuth } from '../middleware/auth';
import { redisRateLimit, strictRateLimit } from '../middleware/rateLimit';

const router = Router();

/**
 * @swagger
 * /api/vehicles:
 *   get:
 *     summary: Получить все транспортные средства
 *     description: Возвращает список всех транспортных средств
 *     tags: [Vehicles]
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
 *         description: Список транспортных средств
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Vehicle'
 *       401:
 *         description: Не авторизован
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/', optionalAuth, redisRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'VEHICLES');
});

/**
 * @swagger
 * /api/vehicles/{id}:
 *   get:
 *     summary: Получить транспортное средство по ID
 *     description: Возвращает информацию о конкретном транспортном средстве
 *     tags: [Vehicles]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Уникальный идентификатор транспортного средства
 *     responses:
 *       200:
 *         description: Транспортное средство
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Vehicle'
 *       404:
 *         description: Транспортное средство не найдено
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/:id', optionalAuth, redisRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'VEHICLES', `/${req.params.id}`);
});

/**
 * @swagger
 * /api/vehicles:
 *   post:
 *     summary: Создать транспортное средство
 *     description: Создает новое транспортное средство
 *     tags: [Vehicles]
 *     security:
 *       - ApiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Vehicle'
 *           examples:
 *             example1:
 *               value:
 *                 name: "Грузовик ГАЗель"
 *                 capacityWeight: 1500
 *                 capacityVolume: 12
 *                 maxDistance: 500
 *                 costPerKm: 25.5
 *     responses:
 *       201:
 *         description: Транспортное средство успешно создано
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Vehicle'
 *       400:
 *         description: Неверные данные запроса
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/', authenticate, strictRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'VEHICLES');
});

/**
 * @swagger
 * /api/vehicles/{id}:
 *   put:
 *     summary: Обновить транспортное средство
 *     description: Обновляет информацию о транспортном средстве
 *     tags: [Vehicles]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Уникальный идентификатор транспортного средства
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Vehicle'
 *     responses:
 *       200:
 *         description: Транспортное средство успешно обновлено
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Vehicle'
 *       404:
 *         description: Транспортное средство не найдено
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.put('/:id', authenticate, strictRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'VEHICLES', `/${req.params.id}`);
});

/**
 * @swagger
 * /api/vehicles/{id}:
 *   delete:
 *     summary: Удалить транспортное средство
 *     description: Удаляет транспортное средство по ID
 *     tags: [Vehicles]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Уникальный идентификатор транспортного средства
 *     responses:
 *       200:
 *         description: Транспортное средство успешно удалено
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: "Транспортное средство удалено"
 *       404:
 *         description: Транспортное средство не найдено
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.delete('/:id', authenticate, strictRateLimit, async (req, res) => {
  await proxyRequest(req, res, 'VEHICLES', `/${req.params.id}`);
});

export default router;

