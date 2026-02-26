/**
 * Конфигурация OSRM серверов
 */

export interface OSRMConfig {
  servers: string[];
  timeout: number;
  retries: number;
  cacheEnabled: boolean;
  cacheTTL: number;
}

/**
 * Получение конфигурации OSRM
 */
export function getOSRMConfig(): OSRMConfig {
  const osrmUrl = process.env.OSRM_URL || 'https://router.project-osrm.org';
  const osrmLocalUrl = process.env.OSRM_LOCAL_URL || 'http://localhost:5001';

  // Список серверов с приоритетом (локальный первый)
  const servers: string[] = [];
  
  // Локальный сервер (если доступен)
  if (osrmLocalUrl && osrmLocalUrl !== '') {
    servers.push(osrmLocalUrl);
  }
  
  // Публичный сервер (fallback)
  servers.push(osrmUrl);

  return {
    servers,
    timeout: parseInt(process.env.OSRM_TIMEOUT || '20000', 10), // 20 секунд
    retries: parseInt(process.env.OSRM_RETRIES || '3', 10),
    cacheEnabled: process.env.OSRM_CACHE_ENABLED !== 'false',
    cacheTTL: parseInt(process.env.OSRM_CACHE_TTL || '86400', 10), // 24 часа
  };
}

