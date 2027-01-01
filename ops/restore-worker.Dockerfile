FROM node:20-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
RUN npm ci
COPY backend ./backend
RUN npm run build --workspace @saptech/backend

FROM postgres:17-alpine
RUN apk add --no-cache nodejs \
  && addgroup -S -g 1000 node \
  && adduser -S -D -H -u 1000 -G node node
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/backend/dist ./backend/dist
COPY --from=build --chown=node:node /app/backend/migrations ./backend/migrations
COPY --from=build --chown=node:node /app/backend/registry-migrations ./backend/registry-migrations
COPY --chown=node:node ops/restore.sh /opt/saptech/restore.sh
RUN mkdir -p /app/restore-jobs /app/private-uploads \
  && chown -R node:node /app /opt/saptech \
  && chmod 0500 /opt/saptech/restore.sh
USER node
CMD ["node", "backend/dist/services/restore-worker.js"]
