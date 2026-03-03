FROM node:18-alpine AS builder

WORKDIR /app

# Создаем структуру как в проекте: shared, contracts, services/api-gateway
COPY shared/ ./shared/
COPY contracts/ ./contracts/
COPY services/api-gateway/package*.json ./services/api-gateway/
# contracts/ нужны в production для загрузки контракта при старте
COPY services/api-gateway/tsconfig.json ./services/api-gateway/

# Устанавливаем зависимости shared
WORKDIR /app/shared
RUN npm install

# Устанавливаем зависимости сервиса
WORKDIR /app/services/api-gateway
RUN npm ci

# Копируем исходный код
COPY services/api-gateway/src/ ./src/

# Собираем проект
RUN npm run build

# Production образ
FROM node:18-alpine

WORKDIR /app

# Копируем package files
COPY services/api-gateway/package*.json ./

# Устанавливаем только production зависимости
RUN npm ci --only=production

# Копируем собранный код и контракты OpenAPI
COPY --from=builder /app/services/api-gateway/dist ./dist
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/shared/node_modules ./shared/node_modules
COPY --from=builder /app/contracts ./contracts

# Открываем порт
EXPOSE 3000

# Запускаем приложение
CMD ["node", "dist/index.js"]

