import { useEffect, useState } from 'react';
import { AppLayout } from './components/Layout/AppLayout';
import { useAppStore } from './stores/useAppStore';

function App() {
  const initialize = useAppStore((state) => state.initialize);
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    // Убираем темную тему - используем только светлую
    document.documentElement.classList.remove('dark');
    
    // Инициализация с обработкой ошибок
    initialize()
      .then(() => {
        setIsInitialized(true);
      })
      .catch((error) => {
        console.error('Ошибка инициализации:', error);
        // Продолжаем работу даже при ошибке инициализации
        setIsInitialized(true);
      });
  }, [initialize]);

  // Показываем загрузку только если еще не инициализировались
  if (!isInitialized) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-yandex-gray">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-yandex-blue border-t-transparent mx-auto mb-4"></div>
          <p className="text-yandex-textSecondary">Загрузка...</p>
        </div>
      </div>
    );
  }

  return <AppLayout />;
}

export default App;

