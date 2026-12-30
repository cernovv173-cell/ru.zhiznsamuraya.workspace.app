import express, { type Request, type RequestHandler, Router } from "express";
import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import type { AdminSessionIdentity } from "../auth/auth.security.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const RELEASE_KEY_PREFIX = "android-app-release:";
const ANDROID_PACKAGE_NAME = "ru.zhiznsamuraya.workspace.app";
const MAX_APK_BYTES = 200 * 1024 * 1024;
const APK_CONTENT_TYPE = "application/vnd.android.package-archive";

const releaseValueSchema = z.object({
  packageName: z.literal(ANDROID_PACKAGE_NAME),
  versionCode: z.number().int().positive().max(2_100_000_000),
  versionName: z.string().min(1).max(64),
  releaseNotes: z.string().max(6000),
  active: z.boolean(),
  storageObjectId: z.uuid().nullable(),
  sizeBytes: z.number().int().positive().max(MAX_APK_BYTES).nullable(),
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/u)
    .nullable(),
  createdAt: z.iso.datetime(),
  uploadedAt: z.iso.datetime().nullable(),
});

type AndroidReleaseValue = z.infer<typeof releaseValueSchema>;

type StoredRelease = {
  readonly key: string;
  readonly value: unknown;
  readonly updatedAt: Date;
};

const createReleaseSchema = z.object({
  versionCode: z.number().int().positive().max(2_100_000_000),
  versionName: z.string().trim().min(1).max(64),
  releaseNotes: z.string().trim().min(1).max(6000),
});
const updateReleaseSchema = z.object({ active: z.boolean() });
const versionParamsSchema = z.object({
  versionCode: z.coerce.number().int().positive().max(2_100_000_000),
});

const releaseKey = (versionCode: number) =>
  `${RELEASE_KEY_PREFIX}${versionCode}`;

const parseRelease = (value: unknown) => releaseValueSchema.safeParse(value);

const requireOwner: RequestHandler = (_request, response, next) => {
  const identity = response.locals.adminSession as
    AdminSessionIdentity | undefined;
  if (identity?.role === "OWNER") {
    next();
    return;
  }
  next(
    new HttpError(
      403,
      "ROLE_FORBIDDEN",
      "Добавлять и менять версии приложения может только владелец.",
    ),
  );
};

const requireStorage = (storage: AppConfig["storage"]) => {
  if (!storage.apiUrl || !storage.projectToken) {
    throw new HttpError(
      503,
      "FILE_STORAGE_NOT_CONFIGURED",
      "Хранилище APK ещё не подключено.",
    );
  }
  return {
    baseUrl: `${storage.apiUrl.replace(/\/+$/u, "")}/objects`,
    token: storage.projectToken,
  };
};

const storageObjectUrl = (baseUrl: string, objectId: string) =>
  `${baseUrl}/${encodeURIComponent(objectId)}`;

const readObjectId = (body: unknown, result: Response): string | null => {
  const candidates: unknown[] = [result.headers.get("x-amazi-object-id")];
  if (typeof body === "object" && body !== null) {
    const record = body as Record<string, unknown>;
    const object =
      typeof record.object === "object" && record.object !== null
        ? (record.object as Record<string, unknown>)
        : undefined;
    candidates.push(
      record.objectId,
      record.object_id,
      record.id,
      object?.id,
      object?.objectId,
    );
  }
  return (
    (candidates.find((candidate) => z.uuid().safeParse(candidate).success) as
      string | undefined) ?? null
  );
};

const isZipArchive = (bytes: Buffer) =>
  bytes.length >= 4 &&
  bytes[0] === 0x50 &&
  bytes[1] === 0x4b &&
  ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
    (bytes[2] === 0x05 && bytes[3] === 0x06) ||
    (bytes[2] === 0x07 && bytes[3] === 0x08));

const serializeRelease = (stored: StoredRelease) => {
  const parsed = parseRelease(stored.value);
  if (!parsed.success || stored.key !== releaseKey(parsed.data.versionCode))
    return null;
  const release = parsed.data;
  return {
    versionCode: release.versionCode,
    versionName: release.versionName,
    packageName: release.packageName,
    releaseNotes: release.releaseNotes,
    active: release.active,
    ready: release.storageObjectId !== null,
    sizeBytes: release.sizeBytes,
    sha256: release.sha256,
    createdAt: release.createdAt,
    uploadedAt: release.uploadedAt,
    updatedAt: stored.updatedAt.toISOString(),
    downloadUrl: release.storageObjectId
      ? `/api/workspace/android-updates/${release.versionCode}/apk`
      : null,
  };
};

const readRelease = async (database: DatabaseClient, versionCode: number) => {
  const stored = await database.appSetting.findUnique({
    where: { key: releaseKey(versionCode) },
    select: { key: true, value: true, updatedAt: true },
  });
  if (!stored) return null;
  const parsed = parseRelease(stored.value);
  if (!parsed.success || stored.key !== releaseKey(versionCode)) return null;
  return { stored, value: parsed.data };
};

const readReleases = async (database: DatabaseClient) => {
  const stored = (await database.appSetting.findMany({
    where: { key: { startsWith: RELEASE_KEY_PREFIX } },
    select: { key: true, value: true, updatedAt: true },
    orderBy: [{ updatedAt: "desc" }, { key: "desc" }],
  })) as StoredRelease[];
  return stored
    .map((entry) => ({ stored: entry, release: serializeRelease(entry) }))
    .filter(
      (
        entry,
      ): entry is {
        stored: StoredRelease;
        release: NonNullable<typeof entry.release>;
      } => entry.release !== null,
    )
    .sort(
      (left, right) => right.release.versionCode - left.release.versionCode,
    );
};

const cleanUpOrphanedObject = async (
  fetcher: typeof fetch,
  baseUrl: string,
  token: string,
  objectId: string,
) => {
  try {
    await fetcher(storageObjectUrl(baseUrl, objectId), {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // A failed cleanup does not make the uploaded release available.
  }
};

export const createAndroidUpdatesRouter = ({
  database,
  storage,
  fetcher = fetch,
}: {
  readonly database?: DatabaseClient;
  readonly storage: AppConfig["storage"];
  readonly fetcher?: typeof fetch;
}): Router => {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  router.get("/android-updates", async (_request, response) => {
    const client = getProjectOperationsDatabase(database);
    const releases = await readReleases(client);
    response.json({
      packageName: ANDROID_PACKAGE_NAME,
      releases: releases.map(({ release }) => release),
    });
  });

  router.get("/android-updates/latest", async (_request, response) => {
    const client = getProjectOperationsDatabase(database);
    const releases = await readReleases(client);
    const latest = releases.find(
      ({ release }) => release.active && release.ready,
    );
    response.json({ release: latest?.release ?? null });
  });

  router.post(
    "/android-updates",
    requireOwner,
    validateRequest({ body: createReleaseSchema }),
    async (_request, response) => {
      const input = response.locals.input.body as z.infer<
        typeof createReleaseSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const releases = await readReleases(client);
      const currentHighest = releases.reduce(
        (highest, { release }) => Math.max(highest, release.versionCode),
        0,
      );
      if (input.versionCode <= currentHighest) {
        throw new HttpError(
          409,
          "VERSION_CODE_NOT_INCREASING",
          "Код новой версии должен быть больше всех уже добавленных версий.",
        );
      }

      const now = new Date().toISOString();
      const value: AndroidReleaseValue = {
        packageName: ANDROID_PACKAGE_NAME,
        versionCode: input.versionCode,
        versionName: input.versionName,
        releaseNotes: input.releaseNotes,
        active: true,
        storageObjectId: null,
        sizeBytes: null,
        sha256: null,
        createdAt: now,
        uploadedAt: null,
      };
      try {
        const stored = await client.appSetting.create({
          data: { key: releaseKey(input.versionCode), value },
          select: { key: true, value: true, updatedAt: true },
        });
        response.status(201).json({ release: serializeRelease(stored) });
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2002"
        ) {
          throw new HttpError(
            409,
            "VERSION_CODE_ALREADY_EXISTS",
            "Такая версия уже существует. Обновите список версий.",
          );
        }
        throw error;
      }
    },
  );

  router.put(
    "/android-updates/:versionCode/apk",
    requireOwner,
    express.raw({
      type: "application/octet-stream",
      limit: MAX_APK_BYTES,
    }),
    validateRequest({ params: versionParamsSchema }),
    async (request: Request, response) => {
      const { versionCode } = response.locals.input.params as z.infer<
        typeof versionParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await readRelease(client, versionCode);
      if (!existing) {
        throw new HttpError(
          404,
          "ANDROID_RELEASE_NOT_FOUND",
          "Сначала добавьте описание версии.",
        );
      }
      if (existing.value.storageObjectId) {
        throw new HttpError(
          409,
          "ANDROID_RELEASE_ALREADY_UPLOADED",
          "APK для этой версии уже загружен. Добавьте новую версию, чтобы заменить сборку.",
        );
      }
      if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
        throw new HttpError(400, "EMPTY_APK", "Выберите APK-файл.");
      }
      if (request.body.length > MAX_APK_BYTES) {
        throw new HttpError(
          413,
          "APK_TOO_LARGE",
          "Размер APK не должен превышать 200 МиБ.",
        );
      }
      if (!isZipArchive(request.body)) {
        throw new HttpError(
          415,
          "APK_ARCHIVE_INVALID",
          "Файл не похож на Android APK. Выберите собранный файл .apk.",
        );
      }

      const { baseUrl, token } = requireStorage(storage);
      const requestId = randomUUID();
      let storedObject: Response;
      try {
        storedObject = await fetcher(baseUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/octet-stream",
            "Content-Length": String(request.body.length),
            "X-Amazi-Filename": encodeURIComponent(
              `zhizn-samuraya-${versionCode}.apk`,
            ),
            "X-Amazi-Content-Type": APK_CONTENT_TYPE,
            "X-Amazi-Request-Id": requestId,
          },
          body: Uint8Array.from(request.body),
        });
      } catch {
        throw new HttpError(
          502,
          "APK_STORAGE_UNAVAILABLE",
          "Не удалось связаться с хранилищем APK. Попробуйте ещё раз.",
        );
      }
      if (!storedObject.ok) {
        throw new HttpError(
          502,
          "APK_STORAGE_UPLOAD_FAILED",
          "Хранилище не приняло APK. Попробуйте ещё раз.",
        );
      }

      let storagePayload: unknown = null;
      try {
        storagePayload = await storedObject.json();
      } catch {
        // Storage may return the object ID in a header instead.
      }
      const storageObjectId = readObjectId(storagePayload, storedObject);
      if (!storageObjectId) {
        throw new HttpError(
          502,
          "APK_STORAGE_INVALID_RESPONSE",
          "Хранилище вернуло неожиданный ответ; версия не опубликована.",
        );
      }

      const updatedValue: AndroidReleaseValue = {
        ...existing.value,
        storageObjectId,
        sizeBytes: request.body.length,
        sha256: createHash("sha256").update(request.body).digest("hex"),
        uploadedAt: new Date().toISOString(),
      };
      let updated: StoredRelease | null = null;
      try {
        updated = (await client.appSetting.update({
          where: { key: releaseKey(versionCode) },
          data: { value: updatedValue },
          select: { key: true, value: true, updatedAt: true },
        })) as StoredRelease;
      } catch (error) {
        let objectWasLinked: boolean | null = null;
        try {
          const confirmed = await readRelease(client, versionCode);
          objectWasLinked =
            confirmed?.value.storageObjectId === storageObjectId;
          if (objectWasLinked) updated = confirmed?.stored ?? null;
        } catch {
          // Do not delete an object if the database write outcome cannot be confirmed.
        }
        if (objectWasLinked === false) {
          await cleanUpOrphanedObject(fetcher, baseUrl, token, storageObjectId);
        }
        if (!updated) throw error;
      }

      response.json({ release: serializeRelease(updated) });
    },
  );

  router.patch(
    "/android-updates/:versionCode",
    requireOwner,
    validateRequest({
      params: versionParamsSchema,
      body: updateReleaseSchema,
    }),
    async (_request, response) => {
      const { versionCode } = response.locals.input.params as z.infer<
        typeof versionParamsSchema
      >;
      const { active } = response.locals.input.body as z.infer<
        typeof updateReleaseSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await readRelease(client, versionCode);
      if (!existing) {
        throw new HttpError(
          404,
          "ANDROID_RELEASE_NOT_FOUND",
          "Версия приложения не найдена.",
        );
      }
      const updated = await client.appSetting.update({
        where: { key: releaseKey(versionCode) },
        data: { value: { ...existing.value, active } },
        select: { key: true, value: true, updatedAt: true },
      });
      response.json({ release: serializeRelease(updated) });
    },
  );

  router.get(
    "/android-updates/:versionCode/apk",
    validateRequest({ params: versionParamsSchema }),
    async (_request, response) => {
      const { versionCode } = response.locals.input.params as z.infer<
        typeof versionParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await readRelease(client, versionCode);
      if (!existing?.value.storageObjectId) {
        throw new HttpError(
          404,
          "ANDROID_APK_NOT_FOUND",
          "Файл APK для этой версии не найден.",
        );
      }

      const { baseUrl, token } = requireStorage(storage);
      let file: Response;
      try {
        file = await fetcher(
          storageObjectUrl(baseUrl, existing.value.storageObjectId),
          { headers: { Authorization: `Bearer ${token}` } },
        );
      } catch {
        throw new HttpError(
          502,
          "APK_STORAGE_UNAVAILABLE",
          "Не удалось получить APK из закрытого хранилища.",
        );
      }
      if (!file.ok || !file.body) {
        throw new HttpError(
          502,
          "APK_STORAGE_DOWNLOAD_FAILED",
          "Хранилище не вернуло файл APK.",
        );
      }

      response.status(200);
      response.setHeader("Content-Type", APK_CONTENT_TYPE);
      response.setHeader("Content-Length", String(existing.value.sizeBytes));
      response.setHeader(
        "Content-Disposition",
        `attachment; filename="zhizn-samuraya-${versionCode}.apk"`,
      );
      response.setHeader("X-Android-App-SHA256", existing.value.sha256 ?? "");
      await pipeline(
        Readable.fromWeb(
          file.body as unknown as import("node:stream/web").ReadableStream,
        ),
        response,
      );
    },
  );

  return router;
};
