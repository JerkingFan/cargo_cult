FROM node:18-alpine AS builder

WORKDIR /app

# Создаем структуру как в проекте: services/route-optimization и shared на одном уровне
COPY shared/ ./shared/
COPY services/route-optimization/package*.json ./services/route-optimization/
COPY services/route-optimization/tsconfig.json ./services/route-optimization/

# Устанавливаем зависимости shared
WORKDIR /app/shared
RUN npm install

# Устанавливаем зависимости сервиса
WORKDIR /app/services/route-optimization
RUN npm ci

# Копируем исходный код
COPY services/route-optimization/src/ ./src/

# Собираем проект
RUN npm run build

FROM node:18-alpine

WORKDIR /app

# Копируем package.json сервиса
COPY services/route-optimization/package*.json ./

RUN npm ci --only=production

COPY --from=builder /app/services/route-optimization/dist ./dist
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/shared/node_modules ./shared/node_modules

EXPOSE 3003

CMD ["node", "dist/index.js"]

