FROM node:20-bookworm-slim AS build

WORKDIR /app/backend

COPY package.json ./package.json
RUN npm install

COPY tsconfig.json ./tsconfig.json
COPY src ./src
COPY migrations ./migrations
COPY registry-migrations ./registry-migrations
RUN npm run build

FROM build AS production-dependencies
RUN npm prune --omit=dev

FROM node:20-bookworm-slim AS api

ENV NODE_ENV=production
ENV PORT=4000
ENV STORAGE_DIR=/app/private-uploads

WORKDIR /app/backend

COPY --from=production-dependencies --chown=node:node /app/backend/node_modules ./node_modules
COPY --from=production-dependencies --chown=node:node /app/backend/package.json ./package.json
COPY --from=production-dependencies --chown=node:node /app/backend/dist ./dist
COPY --from=production-dependencies --chown=node:node /app/backend/migrations ./migrations
COPY --from=production-dependencies --chown=node:node /app/backend/registry-migrations ./registry-migrations

RUN mkdir -p /app/private-uploads && chown node:node /app/private-uploads

USER node

EXPOSE 4000

CMD ["sh", "-c", "node dist/database/migrate.js && exec node dist/server.js"]
