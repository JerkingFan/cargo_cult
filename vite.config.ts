import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      shared: path.resolve(__dirname, './shared'),
    },
  },
  server: {
    host: '0.0.0.0', // Слушать на всех интерфейсах (для доступа извне на сервере)
    port: 5173,
    watch: {
      // Исключаем папки, которые не нужно отслеживать
      ignored: [
        '**/node_modules/**',
        '**/ml_service/.venv/**',
        '**/ml_service/__pycache__/**',
        '**/osrm-data/**',
        '**/.git/**',
        '**/dist/**',
      ],
    },
    proxy: {
      // Прокси для локального OSRM сервера (localhost:5001 на сервере)
      '/osrm-local': {
        target: 'http://localhost:5001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/osrm-local/, ''),
        secure: false,
        timeout: 60000, // 60 секунд таймаут
        configure: (proxy, _options) => {
          proxy.on('error', (err, _req, _res) => {
            console.warn('OSRM local proxy error:', err.message);
          });
        },
      },
      // Прокси для публичного OSRM сервера (fallback)
      '/osrm-api': {
        target: 'https://router.project-osrm.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/osrm-api/, ''),
        secure: true,
        timeout: 60000, // 60 секунд таймаут (увеличено из-за медленных ответов)
        configure: (proxy, _options) => {
          proxy.on('error', (err, _req, _res) => {
            console.warn('OSRM proxy error:', err.message);
          });
        },
      },
      // Прокси для ML сервиса
      '/ml-api': {
        target: 'http://localhost:8008',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ml-api/, ''),
        secure: false,
        timeout: 120000, // 120 секунд таймаут для ML запросов
        configure: (proxy, _options) => {
          proxy.on('error', (err, _req, _res) => {
            console.warn('ML service proxy error:', err.message);
          });
        },
      },
      // Прокси для Hugging Face (для загрузки AI-моделей)
      '/hf-api': {
        target: 'https://huggingface.co',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/hf-api/, ''),
        secure: true,
        timeout: 300000, // 5 минут для загрузки моделей
        configure: (proxy, _options) => {
          proxy.on('error', (err, _req, _res) => {
            console.warn('Hugging Face proxy error:', err.message);
          });
        },
      },
      // Прокси для Hugging Face CDN (для файлов моделей)
      '/hf-cdn': {
        target: 'https://cdn.jsdelivr.net',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/hf-cdn/, ''),
        secure: true,
        timeout: 300000,
        configure: (proxy, _options) => {
          proxy.on('error', (err, _req, _res) => {
            console.warn('Hugging Face CDN proxy error:', err.message);
          });
        },
      },
    },
  },
})


