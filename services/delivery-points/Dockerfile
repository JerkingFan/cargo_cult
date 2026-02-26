FROM node:18-alpine AS builder

WORKDIR /app

# Создаем структуру как в проекте: services/delivery-points и shared на одном уровне
COPY shared/ ./shared/
COPY services/delivery-points/package*.json ./services/delivery-points/
COPY services/delivery-points/tsconfig.json ./services/delivery-points/

# Устанавливаем зависимости shared
WORKDIR /app/shared
RUN npm install

# Устанавливаем зависимости сервиса
WORKDIR /app/services/delivery-points
RUN npm ci

# Копируем исходный код
COPY services/delivery-points/src/ ./src/

# Собираем проект
RUN npm run build

FROM node:18-alpine

WORKDIR /app

# Копируем package.json сервиса
COPY services/delivery-points/package*.json ./

RUN npm ci --only=production

# Копируем собранный код и shared (если нужен в runtime)
COPY --from=builder /app/services/delivery-points/dist ./dist
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/shared/node_modules ./shared/node_modules

EXPOSE 3001

CMD ["node", "dist/index.js"]

