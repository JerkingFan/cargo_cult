import { Request, Response } from 'express';
import {
  getDeliveryPoints,
  getDeliveryPointById,
  createDeliveryPoint,
  updateDeliveryPoint,
  deleteDeliveryPoint,
  createDeliveryPointsBatch,
  deleteDeliveryPoints,
} from '../services/delivery-points.service';
import {
  validateCreateDeliveryPoint,
  validateUpdateDeliveryPoint,
  ValidationError,
} from '../validators/delivery-points.validator';
import { logger } from '../utils/logger';

/**
 * GET / - Получить все точки доставки
 */
export async function getAllDeliveryPoints(req: Request, res: Response) {
  try {
    const points = await getDeliveryPoints();
    res.json(points);
  } catch (error: any) {
    logger.error('Error in getAllDeliveryPoints:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to fetch delivery points',
    });
  }
}

/**
 * GET /:id - Получить точку доставки по ID
 */
export async function getDeliveryPoint(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const point = await getDeliveryPointById(id);

    if (!point) {
      return res.status(404).json({
        error: 'Not Found',
        message: `Delivery point with id ${id} not found`,
      });
    }

    res.json(point);
  } catch (error: any) {
    logger.error('Error in getDeliveryPoint:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to fetch delivery point',
    });
  }
}

/**
 * POST / - Создать точку доставки
 */
export async function createDeliveryPointHandler(req: Request, res: Response) {
  try {
    const validatedData = validateCreateDeliveryPoint(req.body);
    const point = await createDeliveryPoint(validatedData);
    res.status(201).json(point);
  } catch (error: any) {
    if (error instanceof ValidationError) {
      return res.status(400).json({
        error: 'Validation Error',
        message: error.message,
      });
    }

    logger.error('Error in createDeliveryPointHandler:', error);
    logger.error('Error details:', { message: error.message, stack: error.stack, body: req.body });
    
    // Проверяем, является ли ошибка проблемой с подключением к Supabase
    const isSupabaseConnectionError = error?.message?.includes('Supabase недоступен') ||
      error?.message?.includes('Не удалось подключиться') ||
      error?.message?.includes('DNS') ||
      error?.message?.includes('ENOTFOUND') ||
      error?.message?.includes('fetch failed');
    
    res.status(500).json({
      error: 'Internal Server Error',
      message: isSupabaseConnectionError 
        ? 'Не удалось подключиться к базе данных Supabase. Проверьте подключение к интернету и настройки DNS.'
        : (error.message || 'Failed to create delivery point'),
    });
  }
}

/**
 * PUT /:id - Обновить точку доставки
 */
export async function updateDeliveryPointHandler(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const validatedData = validateUpdateDeliveryPoint(req.body);
    
    const point = await updateDeliveryPoint(id, validatedData);
    res.json(point);
  } catch (error: any) {
    if (error instanceof ValidationError) {
      return res.status(400).json({
        error: 'Validation Error',
        message: error.message,
      });
    }

    logger.error('Error in updateDeliveryPointHandler:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to update delivery point',
    });
  }
}

/**
 * DELETE /:id - Удалить точку доставки
 */
export async function deleteDeliveryPointHandler(req: Request, res: Response) {
  try {
    const { id } = req.params;
    await deleteDeliveryPoint(id);
    res.status(204).send();
  } catch (error: any) {
    logger.error('Error in deleteDeliveryPointHandler:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to delete delivery point',
    });
  }
}

/**
 * POST /batch - Массовое создание точек доставки
 */
export async function createDeliveryPointsBatchHandler(req: Request, res: Response) {
  try {
    const { points } = req.body;

    if (!Array.isArray(points) || points.length === 0) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'points must be a non-empty array',
      });
    }

    const validatedPoints = points.map((point: any) => validateCreateDeliveryPoint(point));
    const createdPoints = await createDeliveryPointsBatch(validatedPoints);
    
    res.status(201).json(createdPoints);
  } catch (error: any) {
    if (error instanceof ValidationError) {
      return res.status(400).json({
        error: 'Validation Error',
        message: error.message,
      });
    }

    logger.error('Error in createDeliveryPointsBatchHandler:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to create delivery points',
    });
  }
}

/**
 * DELETE /batch - Массовое удаление точек доставки
 */
export async function deleteDeliveryPointsBatchHandler(req: Request, res: Response) {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'ids must be a non-empty array',
      });
    }

    await deleteDeliveryPoints(ids);
    res.status(204).send();
  } catch (error: any) {
    logger.error('Error in deleteDeliveryPointsBatchHandler:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to delete delivery points',
    });
  }
}

