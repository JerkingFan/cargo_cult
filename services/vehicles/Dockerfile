FROM node:18-alpine AS builder

WORKDIR /app

# Создаем структуру как в проекте: services/vehicles и shared на одном уровне
COPY shared/ ./shared/
COPY services/vehicles/package*.json ./services/vehicles/
COPY services/vehicles/tsconfig.json ./services/vehicles/

# Устанавливаем зависимости shared
WORKDIR /app/shared
RUN npm install

# Устанавливаем зависимости сервиса
WORKDIR /app/services/vehicles
RUN npm ci

# Копируем исходный код
COPY services/vehicles/src/ ./src/

# Собираем проект
RUN npm run build

FROM node:18-alpine

WORKDIR /app

# Копируем package.json сервиса
COPY services/vehicles/package*.json ./

RUN npm ci --only=production

COPY --from=builder /app/services/vehicles/dist ./dist
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/shared/node_modules ./shared/node_modules

EXPOSE 3002

CMD ["node", "dist/index.js"]

