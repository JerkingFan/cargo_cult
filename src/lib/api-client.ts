/**
 * API клиент для работы с API Gateway
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

interface ApiError {
  error: string;
  message: string;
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
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const defaultHeaders: HeadersInit = {
    'Content-Type': 'application/json',
  };

  // Таймаут для запросов (5 секунд)
  const timeout = 5000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        ...defaultHeaders,
        ...options.headers,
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
        errorData || undefined
      );
    }

    // Если ответ пустой (204 No Content), возвращаем null
    if (response.status === 204) {
      return null as T;
    }

    return response.json();
  } catch (error: any) {
    clearTimeout(timeoutId);
    
    // Обработка таймаута
    if (error.name === 'AbortError') {
      throw new ApiClientError('Request timeout - сервер не отвечает', 408);
    }
    
    // Обработка сетевых ошибок
    if (error instanceof ApiClientError) {
      throw error;
    }
    
    throw new ApiClientError(
      error.message || 'Network error',
      0
    );
  }
}

/**
 * GET запрос
 */
export async function get<T>(endpoint: string): Promise<T> {
  return request<T>(endpoint, { method: 'GET' });
}

/**
 * POST запрос
 */
export async function post<T>(endpoint: string, data?: any): Promise<T> {
  return request<T>(endpoint, {
    method: 'POST',
    body: data ? JSON.stringify(data) : undefined,
  });
}

/**
 * PUT запрос
 */
export async function put<T>(endpoint: string, data?: any): Promise<T> {
  return request<T>(endpoint, {
    method: 'PUT',
    body: data ? JSON.stringify(data) : undefined,
  });
}

/**
 * DELETE запрос
 */
export async function del<T>(endpoint: string): Promise<T> {
  return request<T>(endpoint, { method: 'DELETE' });
}

/**
 * Экспорт базового URL для использования в других местах
 */
export { API_BASE_URL };

