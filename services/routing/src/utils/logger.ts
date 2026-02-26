// Используем относительный путь для Docker контекста
// В Docker: /app/services/routing/src/utils -> /app/shared (../../../../shared)
import { createContextLogger } from '../../../../shared/logger';

export const logger = createContextLogger('routing');

