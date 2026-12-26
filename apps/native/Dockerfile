# syntax=docker/dockerfile:1.7
FROM node:24.22.1-bookworm-slim AS build
ARG AMAZI_APP_DIR=.
ENV EXPO_NO_TELEMETRY=1

WORKDIR /app

COPY ["${AMAZI_APP_DIR}/package.json", "${AMAZI_APP_DIR}/pnpm-lock.yaml", "${AMAZI_APP_DIR}/pnpm-workspace.yaml", "./"]

RUN npm install -g pnpm@11.7.0 \
  && pnpm install --frozen-lockfile

COPY ["${AMAZI_APP_DIR}/", "."]

ARG AMAZI_BUILD_REVISION=local

RUN --mount=type=secret,id=application_environment,required=false \
  set -eu; \
  test -n "$AMAZI_BUILD_REVISION"; \
  if [ -f /run/secrets/application_environment ]; then \
    cp /run/secrets/application_environment .env.production.local; \
  fi; \
  rm -rf dist; \
  pnpm run build; \
  rm -f .env.production.local

FROM scratch AS amazi-static
COPY --from=build /app/dist/ /
