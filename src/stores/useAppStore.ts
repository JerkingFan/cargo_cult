import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { 
  DeliveryPoint, 
  Vehicle, 
  Route, 
  OptimizationSettings, 
  TabType 
} from '@/types';
import { calculateOptimalRoutes } from '@/utils/routes';
import * as deliveryPointsService from '@/services/deliveryPoints.service';
import * as vehiclesService from '@/services/vehicles.service';
import * as settingsService from '@/services/settings.service';

interface AppState {
  // Точки
  points: DeliveryPoint[];
  selectedPointId: string | null;
  
  // Транспорт
  vehicles: Vehicle[];
  activeVehicles: string[]; // IDs активных ТС
  
  // Маршруты
  routes: Route[];
  isCalculating: boolean;
  
  // Настройки оптимизации
  optimizationSettings: OptimizationSettings;
  
  // UI состояние
  activeTab: TabType;
  sidebarCollapsed: boolean;
  isDarkMode: boolean;
  
  // Состояние загрузки
  isLoading: boolean;
  error: string | null;
  
  // Действия с точками
  addPoint: (point: Omit<DeliveryPoint, 'id'>) => Promise<void>;
  updatePoint: (id: string, updates: Partial<DeliveryPoint>) => Promise<void>;
  deletePoint: (id: string) => Promise<void>;
  deletePoints: (ids: string[]) => Promise<void>;
  setSelectedPoint: (id: string | null) => void;
  
  // Действия с транспортом
  addVehicle: (vehicle: Omit<Vehicle, 'id'>) => Promise<void>;
  updateVehicle: (id: string, updates: Partial<Vehicle>) => Promise<void>;
  deleteVehicle: (id: string) => Promise<void>;
  toggleVehicleActive: (id: string) => Promise<void>;
  
  // Расчет маршрутов
  calculateRoutes: () => Promise<void>;
  clearRoutes: () => void;
  
  // Настройки
  updateOptimizationSettings: (settings: Partial<OptimizationSettings>) => Promise<void>;
  resetOptimizationSettings: () => void;
  
  // UI действия
  setActiveTab: (tab: TabType) => void;
  toggleSidebar: () => void;
  toggleDarkMode: () => void;
  
  // Инициализация
  initialize: () => Promise<void>;
  loadData: () => Promise<void>;
}

const defaultSettings: OptimizationSettings = {
  minimizeDistance: true,
  minimizeTime: false,
  considerTraffic: false,
  trafficMode: 'now',
  strictTimeWindows: true,
  balanceLoad: true,
  considerWeightVolume: true,
  allowBreaks: true,
  maxRouteLength: 200,
  maxDriverTime: 8,
  maxIdleTime: 30,
  loadingTime: 15,
  timeBuffer: 10,
};

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Начальное состояние
      points: [],
      selectedPointId: null,
      vehicles: [],
      activeVehicles: [],
      routes: [],
      isCalculating: false,
      optimizationSettings: defaultSettings,
      activeTab: 'points',
      sidebarCollapsed: true, // По умолчанию сайдбар закрыт - открывается через кнопки
      isDarkMode: false,
      isLoading: false,
      error: null,
      
      // Действия с точками
      addPoint: async (point) => {
        try {
          set({ isLoading: true, error: null });
          const newPoint = await deliveryPointsService.createDeliveryPoint(point);
          set((state) => ({
            points: [...state.points, newPoint],
            isLoading: false,
          }));
        } catch (error: any) {
          set({ 
            error: error.message || 'Ошибка при добавлении точки',
            isLoading: false 
          });
          throw error;
        }
      },
      
      updatePoint: async (id, updates) => {
        try {
          set({ isLoading: true, error: null });
          const updatedPoint = await deliveryPointsService.updateDeliveryPoint(id, updates);
          set((state) => ({
            points: state.points.map((p) =>
              p.id === id ? updatedPoint : p
            ),
            isLoading: false,
          }));
        } catch (error: any) {
          set({ 
            error: error.message || 'Ошибка при обновлении точки',
            isLoading: false 
          });
          throw error;
        }
      },
      
      deletePoint: async (id) => {
        try {
          set({ isLoading: true, error: null });
          await deliveryPointsService.deleteDeliveryPoint(id);
          set((state) => ({
            points: state.points.filter((p) => p.id !== id),
            selectedPointId: state.selectedPointId === id ? null : state.selectedPointId,
            isLoading: false,
          }));
        } catch (error: any) {
          set({ 
            error: error.message || 'Ошибка при удалении точки',
            isLoading: false 
          });
          throw error;
        }
      },
      
      deletePoints: async (ids) => {
        try {
          set({ isLoading: true, error: null });
          await deliveryPointsService.deleteDeliveryPoints(ids);
          set((state) => ({
            points: state.points.filter((p) => !ids.includes(p.id)),
            selectedPointId: state.selectedPointId && ids.includes(state.selectedPointId) 
              ? null 
              : state.selectedPointId,
            isLoading: false,
          }));
        } catch (error: any) {
          set({ 
            error: error.message || 'Ошибка при удалении точек',
            isLoading: false 
          });
          throw error;
        }
      },
      
      setSelectedPoint: (id) => {
        set({ selectedPointId: id });
      },
      
      // Действия с транспортом
      addVehicle: async (vehicle) => {
        try {
          set({ isLoading: true, error: null });
          const newVehicle = await vehiclesService.createVehicle(vehicle);
          set((state) => ({
            vehicles: [...state.vehicles, newVehicle],
            activeVehicles: vehicle.isActive 
              ? [...state.activeVehicles, newVehicle.id]
              : state.activeVehicles,
            isLoading: false,
          }));
        } catch (error: any) {
          set({ 
            error: error.message || 'Ошибка при добавлении ТС',
            isLoading: false 
          });
          throw error;
        }
      },
      
      updateVehicle: async (id, updates) => {
        try {
          set({ isLoading: true, error: null });
          const updatedVehicle = await vehiclesService.updateVehicle(id, updates);
          set((state) => ({
            vehicles: state.vehicles.map((v) =>
              v.id === id ? updatedVehicle : v
            ),
            activeVehicles: updatedVehicle.isActive
              ? state.activeVehicles.includes(id)
                ? state.activeVehicles
                : [...state.activeVehicles, id]
              : state.activeVehicles.filter((vid) => vid !== id),
            isLoading: false,
          }));
        } catch (error: any) {
          set({ 
            error: error.message || 'Ошибка при обновлении ТС',
            isLoading: false 
          });
          throw error;
        }
      },
      
      deleteVehicle: async (id) => {
        try {
          set({ isLoading: true, error: null });
          await vehiclesService.deleteVehicle(id);
          set((state) => ({
            vehicles: state.vehicles.filter((v) => v.id !== id),
            activeVehicles: state.activeVehicles.filter((vid) => vid !== id),
            isLoading: false,
          }));
        } catch (error: any) {
          set({ 
            error: error.message || 'Ошибка при удалении ТС',
            isLoading: false 
          });
          throw error;
        }
      },
      
      toggleVehicleActive: async (id) => {
        try {
          set({ isLoading: true, error: null });
          const state = get();
          const vehicle = state.vehicles.find(v => v.id === id);
          if (!vehicle) return;
          
          const updatedVehicle = await vehiclesService.updateVehicle(id, {
            isActive: !vehicle.isActive
          });
          
          set({
            activeVehicles: updatedVehicle.isActive
              ? state.activeVehicles.includes(id)
                ? state.activeVehicles
                : [...state.activeVehicles, id]
              : state.activeVehicles.filter((vid) => vid !== id),
            vehicles: state.vehicles.map((v) =>
              v.id === id ? updatedVehicle : v
            ),
            isLoading: false,
          });
        } catch (error: any) {
          set({ 
            error: error.message || 'Ошибка при изменении статуса ТС',
            isLoading: false 
          });
          throw error;
        }
      },
      
      // Расчет маршрутов
      calculateRoutes: async () => {
        set({ isCalculating: true, error: null });
        
        try {
          const state = get();
          
          // Проверка условий
          console.log('Проверка условий для расчета маршрутов:');
          console.log('- Количество точек:', state.points.length);
          console.log('- Количество машин:', state.vehicles.length);
          console.log('- Активные машины:', state.vehicles.filter(v => v.isActive).length);
          
          if (state.points.length === 0) {
            throw new Error('Нет точек доставки. Добавьте точки на карте.');
          }
          
          const activeVehicles = state.vehicles.filter(v => v.isActive);
          if (activeVehicles.length === 0) {
            throw new Error('Нет активных транспортных средств. Включите хотя бы одно ТС.');
          }
          
          const hasDepot = state.points.some(p => p.type === 'depot');
          if (!hasDepot) {
            throw new Error('Не найдена база (depot). Укажите базу среди точек доставки.');
          }
          
          console.log('Начинаем расчет маршрутов...');
          
          // Получаем progress callback из window (будет установлен компонентом)
          const progressCallback = (window as any).__progressCallback;
          
          if (progressCallback) {
            console.log('Progress callback найден:', !!progressCallback.startProgress);
          } else {
            console.warn('Progress callback не найден в window');
          }
          
          // Вызываем асинхронную функцию оптимизации через API Gateway
          const routes = await calculateOptimalRoutes(
            state.points,
            state.vehicles,
            state.optimizationSettings,
            progressCallback
          );
          
          console.log('Маршруты рассчитаны:', routes.length, 'маршрутов');
          set({ routes, isCalculating: false });
        } catch (error: any) {
          console.error('Ошибка расчета маршрутов:', error);
          const errorMessage = error.message || 'Ошибка при расчете маршрутов';
          set({ 
            error: errorMessage,
            isCalculating: false 
          });
          // Ошибка будет показана через toast в компонентах
          // Не используем alert() - блокирует UI
        }
      },
      
      clearRoutes: () => {
        set({ routes: [] });
      },
      
      // Настройки
      updateOptimizationSettings: async (settings) => {
        try {
          const state = get();
          const newSettings = {
            ...state.optimizationSettings,
            ...settings,
          };
          
          // Сохраняем в БД (опционально, можно сохранять только при явном сохранении)
          // await settingsService.saveOptimizationSettings(newSettings);
          
          set({ optimizationSettings: newSettings });
        } catch (error: any) {
          set({ error: error.message || 'Ошибка при обновлении настроек' });
          throw error;
        }
      },
      
      resetOptimizationSettings: () => {
        set({ optimizationSettings: defaultSettings });
      },
      
      // UI действия
      setActiveTab: (tab) => {
        set({ activeTab: tab });
      },
      
      toggleSidebar: () => {
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed }));
      },
      
      toggleDarkMode: () => {
        set((state) => ({ isDarkMode: !state.isDarkMode }));
      },
      
      // Загрузка данных из БД
      loadData: async () => {
        try {
          set({ isLoading: true, error: null });
          
          // Загружаем данные с обработкой ошибок для каждого сервиса отдельно
          // чтобы один упавший сервис не блокировал остальные
          const results = await Promise.allSettled([
            deliveryPointsService.getDeliveryPoints(),
            vehiclesService.getVehicles(),
            settingsService.getOptimizationSettings(),
          ]);
          
          const points = results[0].status === 'fulfilled' ? results[0].value : [];
          const vehicles = results[1].status === 'fulfilled' ? results[1].value : [];
          const settings = results[2].status === 'fulfilled' ? results[2].value : null;
          
          // Логируем ошибки, но не блокируем загрузку
          results.forEach((result, index) => {
            if (result.status === 'rejected') {
              const serviceNames = ['delivery points', 'vehicles', 'optimization settings'];
              console.warn(`Не удалось загрузить ${serviceNames[index]}:`, result.reason);
            }
          });
          
          set({
            points: Array.isArray(points) ? points : [],
            vehicles: Array.isArray(vehicles) ? vehicles : [],
            activeVehicles: Array.isArray(vehicles) ? vehicles.filter(v => v.isActive).map(v => v.id) : [],
            optimizationSettings: settings || defaultSettings,
            isLoading: false,
          });
        } catch (error: any) {
          console.error('Error loading data:', error);
          set({ 
            error: error.message || 'Ошибка при загрузке данных',
            isLoading: false 
          });
        }
      },
      
      // Инициализация - всегда загружает данные из БД
      initialize: async () => {
        await get().loadData();
      },
    }),
    {
      name: 'logistic-optimizer-storage',
      partialize: (state) => ({
        // Сохраняем только UI состояние и настройки, не данные из БД
        optimizationSettings: state.optimizationSettings,
        isDarkMode: state.isDarkMode,
        // points и vehicles НЕ сохраняем - они всегда загружаются из БД
      }),
    }
  )
);

