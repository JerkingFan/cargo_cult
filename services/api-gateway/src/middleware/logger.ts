// Используем относительный путь для Docker контекста
// В Docker: /app/services/api-gateway/src/middleware -> /app/shared (../../../../shared)
import { createContextLogger } from '../../../../shared/logger';

export const logger = createContextLogger('api-gateway');

