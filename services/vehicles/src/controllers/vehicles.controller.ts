import { Request, Response } from 'express';
import {
  getVehicles,
  getVehicleById,
  createVehicle,
  updateVehicle,
  deleteVehicle,
  createVehiclesBatch,
  deleteVehicles,
} from '../services/vehicles.service';
import {
  validateCreateVehicle,
  validateUpdateVehicle,
  ValidationError,
} from '../validators/vehicles.validator';
import { logger } from '../utils/logger';

/**
 * GET / - Получить все транспортные средства
 */
export async function getAllVehicles(req: Request, res: Response) {
  try {
    const vehicles = await getVehicles();
    res.json(vehicles);
  } catch (error: any) {
    logger.error('Error in getAllVehicles:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to fetch vehicles',
    });
  }
}

/**
 * GET /:id - Получить транспортное средство по ID
 */
export async function getVehicle(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const vehicle = await getVehicleById(id);

    if (!vehicle) {
      return res.status(404).json({
        error: 'Not Found',
        message: `Vehicle with id ${id} not found`,
      });
    }

    res.json(vehicle);
  } catch (error: any) {
    logger.error('Error in getVehicle:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to fetch vehicle',
    });
  }
}

/**
 * POST / - Создать транспортное средство
 */
export async function createVehicleHandler(req: Request, res: Response) {
  try {
    const validatedData = validateCreateVehicle(req.body);
    const vehicle = await createVehicle(validatedData);
    res.status(201).json(vehicle);
  } catch (error: any) {
    if (error instanceof ValidationError) {
      return res.status(400).json({
        error: 'Validation Error',
        message: error.message,
      });
    }

    logger.error('Error in createVehicleHandler:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to create vehicle',
    });
  }
}

/**
 * PUT /:id - Обновить транспортное средство
 */
export async function updateVehicleHandler(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const validatedData = validateUpdateVehicle(req.body);

    const vehicle = await updateVehicle(id, validatedData);
    res.json(vehicle);
  } catch (error: any) {
    if (error instanceof ValidationError) {
      return res.status(400).json({
        error: 'Validation Error',
        message: error.message,
      });
    }

    logger.error('Error in updateVehicleHandler:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to update vehicle',
    });
  }
}

/**
 * DELETE /:id - Удалить транспортное средство
 */
export async function deleteVehicleHandler(req: Request, res: Response) {
  try {
    const { id } = req.params;
    await deleteVehicle(id);
    res.status(204).send();
  } catch (error: any) {
    logger.error('Error in deleteVehicleHandler:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to delete vehicle',
    });
  }
}

/**
 * POST /batch - Массовое создание транспортных средств
 */
export async function createVehiclesBatchHandler(req: Request, res: Response) {
  try {
    const { vehicles } = req.body;

    if (!Array.isArray(vehicles) || vehicles.length === 0) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'vehicles must be a non-empty array',
      });
    }

    const validatedVehicles = vehicles.map((vehicle: any) => validateCreateVehicle(vehicle));
    const createdVehicles = await createVehiclesBatch(validatedVehicles);

    res.status(201).json(createdVehicles);
  } catch (error: any) {
    if (error instanceof ValidationError) {
      return res.status(400).json({
        error: 'Validation Error',
        message: error.message,
      });
    }

    logger.error('Error in createVehiclesBatchHandler:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to create vehicles',
    });
  }
}

/**
 * DELETE /batch - Массовое удаление транспортных средств
 */
export async function deleteVehiclesBatchHandler(req: Request, res: Response) {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'ids must be a non-empty array',
      });
    }

    await deleteVehicles(ids);
    res.status(204).send();
  } catch (error: any) {
    logger.error('Error in deleteVehiclesBatchHandler:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to delete vehicles',
    });
  }
}

