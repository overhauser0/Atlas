FROM node:20-slim AS builder
WORKDIR /app

COPY atlas-server/package.json atlas-server/package-lock.json ./atlas-server/
WORKDIR /app/atlas-server
RUN npm ci

WORKDIR /app
COPY packages/shared/src ./packages/shared/src
COPY atlas-server/tsconfig.json ./atlas-server/
COPY atlas-server/src ./atlas-server/src

WORKDIR /app/atlas-server
RUN npm run typecheck && npm run build

FROM node:20-slim AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY atlas-server/package.json atlas-server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder --chown=node:node /app/atlas-server/dist ./dist
RUN mkdir -p /app/uploads && chown node:node /app/uploads

USER node
EXPOSE 5675

CMD ["node", "dist/index.js"]