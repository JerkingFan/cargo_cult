// Используем относительный путь для Docker контекста
// В Docker: /app/services/delivery-points/src/utils -> /app/shared (../../../../shared)
import { createContextLogger } from '../../../../shared/logger';

export const logger = createContextLogger('delivery-points');

