FROM node:20-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
RUN npm ci

COPY backend ./backend
COPY frontend ./frontend
RUN npm run build

FROM build AS production-dependencies
RUN npm prune --omit=dev

FROM node:20-bookworm-slim AS api

ENV NODE_ENV=production
ENV PORT=4000
ENV STORAGE_DIR=/app/private-uploads

WORKDIR /app

COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=production-dependencies --chown=node:node /app/backend/package.json ./backend/package.json
COPY --from=production-dependencies --chown=node:node /app/backend/dist ./backend/dist
COPY --from=production-dependencies --chown=node:node /app/backend/migrations ./backend/migrations
COPY --from=production-dependencies --chown=node:node /app/backend/registry-migrations ./backend/registry-migrations

RUN mkdir -p /app/private-uploads /app/restore-jobs && chown node:node /app/private-uploads /app/restore-jobs

USER node

EXPOSE 4000

CMD ["node", "backend/dist/server.js"]

FROM nginx:stable-alpine AS web

COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html

EXPOSE 80
