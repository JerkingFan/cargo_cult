/**
 * API клиент для работы с API Gateway
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

/** Таймаут по умолчанию (лёгкие запросы) */
const DEFAULT_TIMEOUT_MS = 30_000;
/** Таймаут для тяжёлой оптимизации и медленного OSRM */
export const LONG_REQUEST_TIMEOUT_MS = 120_000;

interface ApiError {
  error: string;
  message: string;
}

export interface RequestOptions extends Omit<RequestInit, 'signal'> {
  /** Таймаут в миллисекундах; по умолчанию 30 сек, для оптимизации/маршрутов лучше 120 сек */
  timeoutMs?: number;
}

/**
 * Базовый класс для обработки ошибок API
 */
export class ApiClientError extends Error {
  constructor(
    message: string,
    public status?: number,
    public response?: ApiError
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

/**
 * Выполнение HTTP запроса с обработкой ошибок и таймаутом
 */
async function request<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, ...fetchOptions } = options;
  const url = `${API_BASE_URL}${endpoint}`;

  const defaultHeaders: HeadersInit = {
    'Content-Type': 'application/json',
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        ...defaultHeaders,
        ...fetchOptions.headers,
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      let errorData: ApiError | null = null;
      try {
        errorData = await response.json();
      } catch {
        // Игнорируем ошибку парсинга JSON
      }

      throw new ApiClientError(
        errorData?.message || `HTTP ${response.status}: ${response.statusText}`,
        response.status,
        errorData ?? undefined
      );
    }

    if (response.status === 204) {
      return null as T;
    }

    return response.json();
  } catch (error: unknown) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiClientError('Request timeout - сервер не отвечает', 408);
    }

    if (error instanceof ApiClientError) {
      throw error;
    }

    throw new ApiClientError(
      error instanceof Error ? error.message : 'Network error',
      0
    );
  }
}

/**
 * GET запрос
 */
export async function get<T>(endpoint: string, options?: RequestOptions): Promise<T> {
  return request<T>(endpoint, { ...options, method: 'GET' });
}

/**
 * POST запрос
 */
export async function post<T>(endpoint: string, data?: unknown, options?: RequestOptions): Promise<T> {
  return request<T>(endpoint, {
    ...options,
    method: 'POST',
    body: data !== undefined && data !== null ? JSON.stringify(data) : undefined,
  });
}

/**
 * PUT запрос
 */
export async function put<T>(endpoint: string, data?: unknown, options?: RequestOptions): Promise<T> {
  return request<T>(endpoint, {
    ...options,
    method: 'PUT',
    body: data !== undefined && data !== null ? JSON.stringify(data) : undefined,
  });
}

/**
 * DELETE запрос
 */
export async function del<T>(endpoint: string, options?: RequestOptions): Promise<T> {
  return request<T>(endpoint, { ...options, method: 'DELETE' });
}

/**
 * Экспорт базового URL для использования в других местах
 */
export { API_BASE_URL };

