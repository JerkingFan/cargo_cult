/**
 * Прямое подключение к Supabase через REST API
 * Обходит проблемы с DNS клиента Supabase
 */

export interface SupabaseRestClient {
  get: <T = any>(table: string, options?: { select?: string; order?: string; limit?: number; eq?: { column: string; value: any } }) => Promise<T[]>;
  getById: <T = any>(table: string, id: string) => Promise<T | null>;
  create: <T = any>(table: string, data: any) => Promise<T>;
  update: <T = any>(table: string, id: string, data: any) => Promise<T>;
  delete: (table: string, id: string) => Promise<void>;
}

let supabaseUrl: string | null = null;
let supabaseKey: string | null = null;

/**
 * Инициализация клиента
 */
export function initSupabaseRest(url: string, key: string): void {
  supabaseUrl = url;
  supabaseKey = key;
}

/**
 * Создание клиента Supabase REST API
 */
export function createSupabaseRestClient(): SupabaseRestClient {
  if (!supabaseUrl || !supabaseKey) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_KEY;
    
    if (!url || !key) {
      throw new Error('SUPABASE_URL and SUPABASE_KEY must be set');
    }
    
    supabaseUrl = url;
    supabaseKey = key;
  }

  const baseUrl = `${supabaseUrl}/rest/v1`;
  const headers = {
    'apikey': supabaseKey,
    'Authorization': `Bearer ${supabaseKey}`,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation',
  };

  return {
    async get<T = any>(table: string, options?: { select?: string; order?: string; limit?: number; eq?: { column: string; value: any } }): Promise<T[]> {
      try {
        let url = `${baseUrl}/${table}`;
        const params = new URLSearchParams();
        
        if (options?.select) {
          params.append('select', options.select);
        } else {
          params.append('select', '*');
        }
        
        if (options?.order) {
          // Формат: column.desc или column.asc
          params.append('order', options.order);
        }
        
        if (options?.limit) {
          params.append('limit', options.limit.toString());
        }
        
        if (options?.eq) {
          // Формат: column=eq.value
          params.append(options.eq.column, `eq.${options.eq.value}`);
        }
        
        if (params.toString()) {
          url += `?${params.toString()}`;
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(url, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          if (response.status === 404) {
            return [];
          }
          const errorText = await response.text();
          throw new Error(`Supabase REST API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        return await response.json();
      } catch (error: any) {
        if (error.name === 'AbortError') {
          throw new Error('Request timeout');
        }
        // Улучшаем сообщение об ошибке для сетевых проблем
        if (error.message?.includes('fetch failed') || error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
          throw new Error(`Не удалось подключиться к Supabase: ${error.message || error.code || 'Unknown error'}`);
        }
        throw error;
      }
    },

    async getById<T = any>(table: string, id: string): Promise<T | null> {
      try {
        const url = `${baseUrl}/${table}?id=eq.${id}&select=*&limit=1`;
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(url, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          if (response.status === 404) {
            return null;
          }
          throw new Error(`Supabase REST API error: ${response.status}`);
        }

        const data = await response.json();
        return data.length > 0 ? data[0] : null;
      } catch (error: any) {
        if (error.name === 'AbortError') {
          throw new Error('Request timeout');
        }
        throw error;
      }
    },

    async create<T = any>(table: string, data: any): Promise<T> {
      try {
        const url = `${baseUrl}/${table}`;
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // Увеличиваем таймаут до 10 секунд

        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(data),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          const errorMessage = `Supabase REST API error: ${response.status} ${response.statusText} - ${errorText}`;
          console.error('Supabase create error:', { url, status: response.status, errorText, data });
          throw new Error(errorMessage);
        }

        const result = await response.json();
        return Array.isArray(result) ? result[0] : result;
      } catch (error: any) {
        if (error.name === 'AbortError') {
          throw new Error('Request timeout - Supabase не отвечает');
        }
        // Пробрасываем оригинальную ошибку с деталями
        if (error.message) {
          throw error;
        }
        throw new Error(`Failed to create record in Supabase: ${error.message || error}`);
      }
    },

    async update<T = any>(table: string, id: string, data: any): Promise<T> {
      try {
        const url = `${baseUrl}/${table}?id=eq.${id}`;
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(url, {
          method: 'PATCH',
          headers,
          body: JSON.stringify(data),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Supabase REST API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        const result = await response.json();
        return Array.isArray(result) ? result[0] : result;
      } catch (error: any) {
        if (error.name === 'AbortError') {
          throw new Error('Request timeout');
        }
        throw error;
      }
    },

    async delete(table: string, id: string): Promise<void> {
      try {
        const url = `${baseUrl}/${table}?id=eq.${id}`;
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(url, {
          method: 'DELETE',
          headers,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok && response.status !== 204) {
          const errorText = await response.text();
          throw new Error(`Supabase REST API error: ${response.status} ${response.statusText} - ${errorText}`);
        }
      } catch (error: any) {
        if (error.name === 'AbortError') {
          throw new Error('Request timeout');
        }
        throw error;
      }
    },
  };
}

