import { Request, Response } from 'express';
import { optimizeRoutes } from '../services/optimization.service';
import { publishOptimizationTask, getOptimizationStatus } from '../queue/optimization.queue';
import {
  OptimizationRequest,
  OptimizationSettings,
  DEFAULT_OPTIMIZATION_SETTINGS,
} from '../types/optimization.types';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

function mergeSettings(partial?: Partial<OptimizationSettings> | null): OptimizationSettings {
  if (!partial || typeof partial !== 'object') {
    return { ...DEFAULT_OPTIMIZATION_SETTINGS };
  }
  return { ...DEFAULT_OPTIMIZATION_SETTINGS, ...partial };
}

/**
 * Синхронная оптимизация маршрутов
 */
export async function optimizeRoutesSync(req: Request, res: Response) {
  try {
    const { points, vehicles, settings: rawSettings } = req.body;

    if (!points || !vehicles) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing required fields: points, vehicles',
      });
    }

    const settings = mergeSettings(rawSettings);
    const routes = await optimizeRoutes(points, vehicles, settings);

    res.json({
      routes,
      cached: false,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to optimize routes';
    logger.error('Optimization error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message,
    });
  }
}

/**
 * Асинхронная оптимизация маршрутов (через очередь)
 */
export async function optimizeRoutesAsync(req: Request, res: Response) {
  try {
    const { points, vehicles, settings: rawSettings } = req.body;

    if (!points || !vehicles) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing required fields: points, vehicles',
      });
    }

    const settings = mergeSettings(rawSettings);
    const requestId = `opt-${uuidv4()}`;

    const optimizationRequest: OptimizationRequest = {
      requestId,
      points,
      vehicles,
      settings,
    };

    const published = await publishOptimizationTask(optimizationRequest);

    if (!published) {
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to publish optimization task',
      });
    }

    res.status(202).json({
      requestId,
      status: 'pending',
      message: 'Optimization task queued',
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to queue optimization task';
    logger.error('Error publishing optimization task:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message,
    });
  }
}

/**
 * Получение статуса оптимизации
 */
export async function getOptimizationStatusHandler(req: Request, res: Response) {
  try {
    const { requestId } = req.params;

    if (!requestId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing requestId parameter',
      });
    }

    const status = await getOptimizationStatus(requestId);

    if (!status) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'Optimization request not found',
      });
    }

    res.json(status);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to get optimization status';
    logger.error('Error getting optimization status:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message,
    });
  }
}

