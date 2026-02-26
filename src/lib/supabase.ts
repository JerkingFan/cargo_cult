import { createClient } from '@supabase/supabase-js';

// Получаем переменные окружения
// Используем type assertion через unknown для обхода проверки типов
const supabaseUrl = (import.meta as unknown as { env: { VITE_SUPABASE_URL?: string } }).env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = (import.meta as unknown as { env: { VITE_SUPABASE_ANON_KEY?: string } }).env.VITE_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase URL и Anon Key не настроены. ' +
    'Создайте файл .env и добавьте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY'
  );
}

// Создаем клиент Supabase
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false, // Не сохраняем сессию в localStorage
    autoRefreshToken: false, // Не обновляем токен автоматически
  },
});



