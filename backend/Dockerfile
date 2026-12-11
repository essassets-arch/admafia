FROM node:20-alpine AS frontend-builder

WORKDIR /site
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
ENV VITE_API_BASE_URL=/api
RUN npm run build
RUN npm run build:ssr

FROM node:20-alpine AS backend

RUN apk add --no-cache mongodb-tools openssl bash

WORKDIR /app

# Deterministic production dependency install from lockfile
COPY backend/package*.json ./
RUN npm ci --omit=dev

# Copy immutable application files and compiled SSR frontend bundle
COPY backend/ ./
COPY --from=frontend-builder /site/dist /frontend/dist
COPY --from=frontend-builder /site/node_modules /frontend/node_modules

# Prepare writable data directories owned by non-root `node` user
RUN mkdir -p /app/uploads/marketing /backups && \
    chown -R node:node /app /backups /frontend

USER node

EXPOSE 5000

CMD ["node", "server.js"]
