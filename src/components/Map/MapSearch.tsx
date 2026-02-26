import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { geocodeAddress } from '@/utils/geocoding';
import { useToast } from '@/contexts/ToastContext';

export function MapSearch() {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const { showError, showSuccess } = useToast();

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const coordinates = await geocodeAddress(searchQuery);
      // Здесь можно добавить точку на карту или переместить карту к найденному адресу
      console.log('Найденный адрес:', searchQuery, coordinates);
      showSuccess(`Адрес найден: ${searchQuery}`);
    } catch (error) {
      console.error('Ошибка поиска:', error);
      showError('Не удалось найти адрес. Попробуйте другой запрос.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  const handleClear = () => {
    setSearchQuery('');
  };

  return (
    <div className="absolute top-6 left-6 z-[1000] w-[420px]">
      <div className="relative bg-white rounded-xl shadow-premium border-2 border-yandex-grayBorder overflow-hidden focus-within:border-yandex-blue focus-within:shadow-premium-hover transition-all duration-300">
        <div className="flex items-center">
          <div className="flex items-center justify-center w-12 h-12 text-yandex-textSecondary">
            <Search className="w-5 h-5" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Найдите адрес на карте..."
            className="flex-1 h-12 px-2 text-base text-yandex-text placeholder-yandex-textSecondary outline-none bg-transparent"
            disabled={isSearching}
            title="Введите адрес для поиска на карте"
          />
          {searchQuery && (
            <button
              onClick={handleClear}
              className="flex items-center justify-center w-10 h-10 text-yandex-textSecondary hover:text-yandex-text hover:bg-yandex-grayLight transition-colors"
              aria-label="Очистить"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={handleSearch}
            disabled={isSearching || !searchQuery.trim()}
            className="px-4 h-12 bg-[linear-gradient(135deg,#0066ff_0%,#0052cc_100%)] text-white font-bold hover:bg-[linear-gradient(135deg,#3385ff_0%,#0066ff_100%)] disabled:bg-yandex-grayBorder disabled:text-yandex-textSecondary disabled:cursor-not-allowed transition-all duration-300 shadow-lg hover:shadow-glow"
          >
            {isSearching ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              'Найти'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

