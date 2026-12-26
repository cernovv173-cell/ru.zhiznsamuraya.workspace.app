# syntax=docker/dockerfile:1.7
FROM node:24.22.1-bookworm-slim AS base
WORKDIR /app

# Prisma needs OpenSSL for client generation and production migrations.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

FROM base AS build
ARG AMAZI_APP_DIR=.

COPY ["${AMAZI_APP_DIR}/package.json", "${AMAZI_APP_DIR}/pnpm-lock.yaml", "${AMAZI_APP_DIR}/pnpm-workspace.yaml", "${AMAZI_APP_DIR}/prisma.config.ts", "${AMAZI_APP_DIR}/tsconfig.json", "./"]
COPY ["${AMAZI_APP_DIR}/prisma", "./prisma"]

RUN npm install -g pnpm@11.7.0 \
  && pnpm install --frozen-lockfile

COPY ["${AMAZI_APP_DIR}/src", "./src"]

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

EXPOSE 3000
USER node
CMD ["node", "dist/server.js"]
