FROM node:18-alpine AS builder

WORKDIR /app

# Создаем структуру как в проекте: services/routing и shared на одном уровне
COPY shared/ ./shared/
COPY services/routing/package*.json ./services/routing/
COPY services/routing/tsconfig.json ./services/routing/

# Устанавливаем зависимости shared
WORKDIR /app/shared
RUN npm install

# Устанавливаем зависимости сервиса
WORKDIR /app/services/routing
RUN npm ci

# Копируем исходный код
COPY services/routing/src/ ./src/

# Собираем проект
RUN npm run build

FROM node:18-alpine

WORKDIR /app

# Копируем package.json сервиса
COPY services/routing/package*.json ./

RUN npm ci --only=production

COPY --from=builder /app/services/routing/dist ./dist
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/shared/node_modules ./shared/node_modules

EXPOSE 3004

CMD ["node", "dist/index.js"]

