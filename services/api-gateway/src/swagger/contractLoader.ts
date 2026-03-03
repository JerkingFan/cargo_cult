/**
 * Загрузка единого контракта API из contracts/openapi.yaml
 */
import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import { logger } from '../middleware/logger';

const FILENAME = 'openapi.yaml';

function findContractPath(): string | null {
  const candidates = [
    path.join(process.cwd(), 'contracts', FILENAME),
    path.join(process.cwd(), '..', '..', 'contracts', FILENAME),
    path.join(__dirname, '..', 'contracts', FILENAME),
    path.join(__dirname, '..', '..', '..', '..', 'contracts', FILENAME),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * Загружает контракт OpenAPI из YAML (единый источник истины).
 * В Docker ожидается монтирование/копирование contracts/ в образ.
 */
export function loadContractSchema(): Record<string, unknown> | null {
  const contractPath = findContractPath();
  if (!contractPath) {
    logger.warn('Contract file contracts/openapi.yaml not found; using only aggregated schemas');
    return null;
  }
  try {
    const content = fs.readFileSync(contractPath, 'utf8');
    const schema = yaml.load(content) as Record<string, unknown>;
    if (schema && typeof schema === 'object') {
      logger.info(`Loaded API contract from ${contractPath}`);
      return schema;
    }
  } catch (err: unknown) {
    logger.error(`Failed to load contract from ${contractPath}: ${err}`);
  }
  return null;
}
