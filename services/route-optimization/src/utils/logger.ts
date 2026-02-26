// Используем относительный путь для Docker контекста
// В Docker: /app/services/route-optimization/src/utils -> /app/shared (../../../../shared)
import { createContextLogger } from '../../../../shared/logger';

export const logger = createContextLogger('route-optimization');

