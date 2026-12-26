# syntax=docker/dockerfile:1.7
# amazi-context=repository
FROM node:24.22.1-bookworm-slim AS base
WORKDIR /app

# Prisma needs OpenSSL for client generation and production migrations.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

FROM base AS web-build
WORKDIR /web

RUN npm install -g pnpm@11.7.0

COPY apps/web/package.json apps/web/pnpm-lock.yaml apps/web/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY apps/web/ ./
ARG AMAZI_BUILD_REVISION=local
RUN test -n "$AMAZI_BUILD_REVISION" \
  && pnpm run build

FROM base AS build
COPY apps/api/package.json apps/api/pnpm-lock.yaml apps/api/pnpm-workspace.yaml apps/api/prisma.config.ts apps/api/tsconfig.json ./
COPY apps/api/prisma ./prisma

RUN npm install -g pnpm@11.7.0 \
  && pnpm install --frozen-lockfile

COPY apps/api/src ./src

ARG AMAZI_BUILD_REVISION=local
RUN test -n "$AMAZI_BUILD_REVISION" \
  && pnpm run build \
  && pnpm prune --prod --ignore-scripts

FROM base AS production
ENV NODE_ENV=production PORT=3000

COPY --from=build /app/package.json /app/prisma.config.ts ./
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=web-build /web/dist ./web-dist

EXPOSE 3000
USER node
CMD ["node", "dist/server.js"]
