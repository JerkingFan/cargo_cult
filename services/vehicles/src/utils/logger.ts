// Используем относительный путь для Docker контекста
// В Docker: /app/services/vehicles/src/utils -> /app/shared (../../../../shared)
import { createContextLogger } from '../../../../shared/logger';

export const logger = createContextLogger('vehicles');

