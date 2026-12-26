import { Router } from "express";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";

import type { AppConfig } from "../../lib/config.js";
import { HttpError } from "../../lib/http/http-error.js";
import {
  type AndroidRelease,
  currentAndroidRelease,
} from "./android-release.js";

const APK_CONTENT_TYPE = "application/vnd.android.package-archive";

const toPublicRelease = ({
  storageObjectId: _storageObjectId,
  ...release
}: AndroidRelease) => release;

const contentDisposition = (fileName: string) =>
  `attachment; filename*=UTF-8''${encodeURIComponent(fileName).replaceAll("'", "%27")}`;

export const createMobileAppRouter = ({
  storage,
  release = currentAndroidRelease,
  fetcher = fetch,
}: {
  readonly storage: AppConfig["storage"];
  readonly release?: AndroidRelease | null;
  readonly fetcher?: typeof fetch;
}): Router => {
  const router = Router();

  router.get("/mobile-app/android", (_request, response) => {
    response.json({ release: release ? toPublicRelease(release) : null });
  });

  router.get("/mobile-app/android/download", async (_request, response) => {
    if (!release) {
      throw new HttpError(
        404,
        "APP_RELEASE_NOT_FOUND",
        "Сборка приложения пока не загружена.",
      );
    }
    if (!storage.apiUrl || !storage.projectToken) {
      throw new HttpError(
        503,
        "FILE_STORAGE_NOT_CONFIGURED",
        "Хранилище файлов ещё не подключено.",
      );
    }

    const objectUrl = `${storage.apiUrl.replace(/\/+$/u, "")}/objects/${encodeURIComponent(release.storageObjectId)}`;
    let stored: Response;
    try {
      stored = await fetcher(objectUrl, {
        headers: { Authorization: `Bearer ${storage.projectToken}` },
      });
    } catch {
      throw new HttpError(
        502,
        "FILE_STORAGE_UNAVAILABLE",
        "Не удалось получить приложение из хранилища.",
      );
    }
    if (!stored.ok || !stored.body) {
      throw new HttpError(
        502,
        "APP_DOWNLOAD_FAILED",
        "Файл приложения временно недоступен.",
      );
    }
    const storedLength = stored.headers.get("content-length");
    if (storedLength !== null && Number(storedLength) !== release.sizeBytes) {
      await stored.body.cancel();
      throw new HttpError(
        502,
        "FILE_SIZE_MISMATCH",
        "Файл приложения в хранилище повреждён. Загрузите сборку заново.",
      );
    }

    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Type", APK_CONTENT_TYPE);
    response.setHeader("Content-Length", String(release.sizeBytes));
    response.setHeader(
      "Content-Disposition",
      contentDisposition(release.fileName),
    );
    response.status(200);
    try {
      await pipeline(
        Readable.fromWeb(stored.body as WebReadableStream<Uint8Array>),
        response,
      );
    } catch (error) {
      // Once bytes are flowing, an aborted phone download can only end the
      // connection; the error handler can no longer send a JSON response.
      if (!response.headersSent) throw error;
      response.destroy();
    }
  });

  return router;
};
