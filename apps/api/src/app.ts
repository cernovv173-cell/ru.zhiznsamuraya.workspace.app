import express, { type Express } from "express";
import helmet from "helmet";
import { extname, resolve } from "node:path";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";

import type { AppConfig } from "./lib/config.js";
import type { Database } from "./lib/database/database.js";
import { errorHandler } from "./lib/http/error-handler.js";
import { HttpError } from "./lib/http/http-error.js";
import { notFoundHandler } from "./lib/http/not-found-handler.js";
import { createApiRouter } from "./routes.js";

type CreateAppOptions = {
  readonly config: AppConfig;
  readonly database?: Database;
  readonly logger: Logger;
  readonly webAssetsDirectory?: string;
};

export const createApp = ({
  config,
  database,
  logger,
  webAssetsDirectory = resolve(process.cwd(), "web-dist"),
}: CreateAppOptions): Express => {
  const app = express();
  const allowedOrigins = new Set(config.allowedOrigins);

  app.disable("x-powered-by");
  // Amazi routes requests through one reverse-proxy hop before the API.
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    pinoHttp({
      autoLogging: {
        ignore: (request) =>
          request.method === "GET" && request.url === "/health",
      },
      logger,
    }),
  );
  app.use((request, response, next) => {
    const origin = request.header("origin");
    if (origin && !allowedOrigins.has(origin)) {
      next(
        new HttpError(
          403,
          "ORIGIN_NOT_ALLOWED",
          "Этот источник не может обращаться к рабочей зоне.",
        ),
      );
      return;
    }
    if (origin) {
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Access-Control-Allow-Credentials", "true");
      response.setHeader("Vary", "Origin");
    }
    if (request.method === "OPTIONS") {
      response.setHeader(
        "Access-Control-Allow-Methods",
        "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
      );
      response.setHeader(
        "Access-Control-Allow-Headers",
        [
          "Content-Type",
          "X-Project-File-Name",
          "X-Project-File-Content-Type",
          "X-Project-File-Caption",
          "X-Project-File-Context-Type",
          "X-Project-File-Context-Id",
          "X-Project-Upload-Id",
        ].join(", "),
      );
      response.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json({ status: "ok" });
  });
  app.use("/api", createApiRouter({ database, config }));

  if (config.nodeEnv === "production") {
    app.use(express.static(webAssetsDirectory, { index: false }));
    app.use((request, response, next) => {
      if (
        request.method !== "GET" ||
        request.path === "/api" ||
        request.path.startsWith("/api/") ||
        extname(request.path)
      ) {
        next();
        return;
      }

      response.sendFile(resolve(webAssetsDirectory, "index.html"), (error) => {
        if (error) next(error);
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
