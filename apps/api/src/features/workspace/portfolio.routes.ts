import express, { type Request, Router } from "express";
import { randomUUID } from "node:crypto";
import { basename, extname } from "node:path";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const itemParamsSchema = z.object({ itemId: z.uuid() });
const imageMimeTypes = ["image/png", "image/jpeg", "image/webp"] as const;
type ImageMimeType = (typeof imageMimeTypes)[number];
const imageExtensionToMime: Record<string, ImageMimeType> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};
const highlightSchema = z.string().trim().min(1).max(180);
const itemBodySchema = z.object({
  title: z.string().trim().min(1).max(160),
  badge: z.string().trim().min(1).max(80).default("Проект"),
  description: z.string().trim().min(1).max(2000),
  highlights: z.array(highlightSchema).max(6).default([]),
  active: z.boolean().default(true),
  position: z.number().int().min(0).max(10000).default(0),
});
const itemUpdateSchema = itemBodySchema
  .partial()
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите поле для изменения.",
  );

const itemSelect = {
  id: true,
  title: true,
  badge: true,
  description: true,
  highlights: true,
  imageStorageObjectId: true,
  imageName: true,
  imageContentType: true,
  imageSizeBytes: true,
  imagePath: true,
  active: true,
  position: true,
  createdAt: true,
  updatedAt: true,
} as const;

const publicItemSelect = {
  id: true,
  title: true,
  badge: true,
  description: true,
  highlights: true,
  imageStorageObjectId: true,
  imagePath: true,
  active: true,
  position: true,
} as const;

const safeHeader = (request: Request, name: string, maxLength: number) => {
  const value = request.header(name);
  delete request.headers[name.toLowerCase()];
  if (!value) return "";
  try {
    return decodeURIComponent(value)
      .replace(/[\u0000-\u001f\u007f]/gu, "")
      .trim()
      .slice(0, maxLength);
  } catch {
    throw new HttpError(
      400,
      "INVALID_IMAGE_METADATA",
      "Проверьте название файла изображения.",
    );
  }
};

const safeFileName = (value: string) => {
  const normalized = basename(value.replaceAll("\\", "/"))
    .replace(/[\u0000-\u001f\u007f]/gu, "")
    .replace(/[<>:"|?*]/gu, "-")
    .trim();
  if (!normalized || normalized === "." || normalized === "..") {
    throw new HttpError(400, "INVALID_FILE_NAME", "Выберите файл изображения.");
  }
  return normalized.slice(0, 255);
};

const requireStorage = (storage: AppConfig["storage"]) => {
  if (!storage.apiUrl || !storage.projectToken) {
    throw new HttpError(
      503,
      "FILE_STORAGE_NOT_CONFIGURED",
      "Хранилище изображений ещё не подключено.",
    );
  }
  return {
    baseUrl: `${storage.apiUrl.replace(/\/+$/u, "")}/objects`,
    token: storage.projectToken,
  };
};

const storageObjectUrl = (baseUrl: string, objectId: string) =>
  `${baseUrl}/${encodeURIComponent(objectId)}`;

const extractObjectId = (body: unknown, response: Response): string | null => {
  const candidates: unknown[] = [response.headers.get("x-amazi-object-id")];
  if (typeof body === "object" && body !== null) {
    const value = body as Record<string, unknown>;
    const object =
      typeof value.object === "object" && value.object !== null
        ? (value.object as Record<string, unknown>)
        : undefined;
    candidates.push(
      value.objectId,
      value.object_id,
      value.id,
      object?.id,
      object?.objectId,
    );
  }
  return (
    (candidates.find((candidate) => z.uuid().safeParse(candidate).success) as
      string | undefined) ?? null
  );
};

const detectImageMime = (bytes: Buffer): ImageMimeType | null => {
  if (
    bytes.length >= 8 &&
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
};

const isMissingRecord = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2025";

const imageUrlFor = (item: {
  id: string;
  imageStorageObjectId: string | null;
  imagePath: string | null;
}) =>
  item.imageStorageObjectId
    ? `/api/public/portfolio/${encodeURIComponent(item.id)}/image`
    : item.imagePath;

const serializeItem = <
  T extends {
    id: string;
    title: string;
    badge: string;
    description: string;
    highlights: string[];
    imageStorageObjectId: string | null;
    imageContentType: string | null;
    imageSizeBytes: bigint | null;
    imagePath: string | null;
    active: boolean;
    position: number;
    createdAt: Date;
    updatedAt: Date;
  },
>(
  item: T,
) => ({
  id: item.id,
  title: item.title,
  badge: item.badge,
  description: item.description,
  highlights: item.highlights,
  imageUrl: imageUrlFor(item),
  canAttachToVk: Boolean(
    item.imageStorageObjectId &&
    z.uuid().safeParse(item.imageStorageObjectId).success &&
    imageMimeTypes.includes(item.imageContentType as ImageMimeType) &&
    item.imageSizeBytes !== null &&
    item.imageSizeBytes > 0n &&
    item.imageSizeBytes <= BigInt(MAX_IMAGE_BYTES),
  ),
  active: item.active,
  position: item.position,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

export const createPortfolioRouter = ({
  database,
  storage,
  fetcher = fetch,
}: {
  readonly database?: DatabaseClient;
  readonly storage: AppConfig["storage"];
  readonly fetcher?: typeof fetch;
}): Router => {
  const router = Router();

  router.get("/portfolio", async (_request, response) => {
    const items = await getProjectOperationsDatabase(
      database,
    ).workspacePortfolioItem.findMany({
      select: itemSelect,
      orderBy: [
        { active: "desc" },
        { position: "asc" },
        { createdAt: "desc" },
        { id: "asc" },
      ],
    });
    response.json({ items: items.map(serializeItem) });
  });

  router.post(
    "/portfolio",
    validateRequest({ body: itemBodySchema }),
    async (_request, response) => {
      const input = response.locals.input.body as z.infer<
        typeof itemBodySchema
      >;
      const item = await getProjectOperationsDatabase(
        database,
      ).workspacePortfolioItem.create({
        data: input,
        select: itemSelect,
      });
      response.status(201).json({ item: serializeItem(item) });
    },
  );

  router.patch(
    "/portfolio/:itemId",
    validateRequest({ params: itemParamsSchema, body: itemUpdateSchema }),
    async (_request, response, next) => {
      const { itemId } = response.locals.input.params as z.infer<
        typeof itemParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof itemUpdateSchema
      >;
      try {
        const item = await getProjectOperationsDatabase(
          database,
        ).workspacePortfolioItem.update({
          where: { id: itemId },
          data: input,
          select: itemSelect,
        });
        response.json({ item: serializeItem(item) });
      } catch (error) {
        if (isMissingRecord(error)) {
          next(
            new HttpError(
              404,
              "PORTFOLIO_ITEM_NOT_FOUND",
              "Работа не найдена.",
            ),
          );
          return;
        }
        next(error);
      }
    },
  );

  router.post(
    "/portfolio/:itemId/image",
    validateRequest({ params: itemParamsSchema }),
    express.raw({ type: "application/octet-stream", limit: MAX_IMAGE_BYTES }),
    async (request, response) => {
      const { itemId } = response.locals.input.params as z.infer<
        typeof itemParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const item = await client.workspacePortfolioItem.findUnique({
        where: { id: itemId },
        select: {
          id: true,
          imageStorageObjectId: true,
        },
      });
      if (!item)
        throw new HttpError(
          404,
          "PORTFOLIO_ITEM_NOT_FOUND",
          "Работа не найдена.",
        );
      if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
        throw new HttpError(
          400,
          "EMPTY_IMAGE",
          "Выберите непустое изображение.",
        );
      }

      const fileName = safeFileName(
        safeHeader(request, "x-portfolio-image-name", 512),
      );
      const declaredMime = safeHeader(
        request,
        "x-portfolio-image-content-type",
        80,
      ).toLowerCase();
      const extensionMime =
        imageExtensionToMime[extname(fileName).toLowerCase()];
      const actualMime = detectImageMime(request.body);
      if (
        !imageMimeTypes.includes(declaredMime as ImageMimeType) ||
        extensionMime !== declaredMime ||
        actualMime !== declaredMime
      ) {
        throw new HttpError(
          415,
          "IMAGE_TYPE_NOT_ALLOWED",
          "Загрузите настоящее изображение PNG, JPG или WebP.",
        );
      }

      const { baseUrl, token } = requireStorage(storage);
      const requestIdValue = request.header("x-portfolio-upload-id");
      delete request.headers["x-portfolio-upload-id"];
      const requestId =
        requestIdValue && z.uuid().safeParse(requestIdValue).success
          ? requestIdValue
          : randomUUID();
      let stored: Response;
      try {
        stored = await fetcher(baseUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/octet-stream",
            "Content-Length": String(request.body.length),
            "X-Amazi-Filename": encodeURIComponent(fileName),
            "X-Amazi-Content-Type": declaredMime,
            "X-Amazi-Request-Id": requestId,
          },
          body: Uint8Array.from(request.body),
        });
      } catch {
        throw new HttpError(
          502,
          "FILE_STORAGE_UNAVAILABLE",
          "Не удалось связаться с хранилищем изображений. Попробуйте ещё раз.",
        );
      }
      if (!stored.ok) {
        throw new HttpError(
          502,
          "FILE_STORAGE_UPLOAD_FAILED",
          "Хранилище не приняло изображение. Попробуйте ещё раз.",
        );
      }
      let storagePayload: unknown = null;
      try {
        storagePayload = await stored.json();
      } catch {
        // The object ID may be returned in a response header instead.
      }
      const storageObjectId = extractObjectId(storagePayload, stored);
      if (!storageObjectId) {
        throw new HttpError(
          502,
          "FILE_STORAGE_INVALID_RESPONSE",
          "Хранилище вернуло неожиданный ответ. Изображение не сохранено.",
        );
      }

      let updated;
      try {
        updated = await client.workspacePortfolioItem.update({
          where: { id: itemId },
          data: {
            imageStorageObjectId: storageObjectId,
            imageName: fileName,
            imageContentType: declaredMime,
            imageSizeBytes: BigInt(request.body.length),
            imagePath: null,
          },
          select: itemSelect,
        });
      } catch (error) {
        try {
          const alreadyLinked = await client.workspacePortfolioItem.findFirst({
            where: { imageStorageObjectId: storageObjectId },
            select: { id: true },
          });
          if (!alreadyLinked) {
            await fetcher(storageObjectUrl(baseUrl, storageObjectId), {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            });
          }
        } catch {
          // Keep the object if the database outcome cannot be confirmed.
        }
        if (isMissingRecord(error)) {
          throw new HttpError(
            404,
            "PORTFOLIO_ITEM_NOT_FOUND",
            "Работа не найдена.",
          );
        }
        throw error;
      }

      if (
        item.imageStorageObjectId &&
        item.imageStorageObjectId !== storageObjectId
      ) {
        try {
          await fetcher(storageObjectUrl(baseUrl, item.imageStorageObjectId), {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          });
        } catch {
          // A successfully linked image remains usable even if cleanup is delayed.
        }
      }

      response.json({ item: serializeItem(updated) });
    },
  );

  return router;
};

export const createPublicPortfolioRouter = ({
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
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  router.get("/", async (_request, response) => {
    const items = await getProjectOperationsDatabase(
      database,
    ).workspacePortfolioItem.findMany({
      where: { active: true },
      select: publicItemSelect,
      orderBy: [{ position: "asc" }, { createdAt: "desc" }, { id: "asc" }],
    });
    response.json({
      items: items.map((item) => ({
        id: item.id,
        title: item.title,
        badge: item.badge,
        description: item.description,
        highlights: item.highlights,
        imageUrl: imageUrlFor(item),
      })),
    });
  });

  router.get(
    "/:itemId/image",
    validateRequest({ params: itemParamsSchema }),
    async (_request, response) => {
      const { itemId } = response.locals.input.params as z.infer<
        typeof itemParamsSchema
      >;
      const item = await getProjectOperationsDatabase(
        database,
      ).workspacePortfolioItem.findFirst({
        where: { id: itemId, active: true },
        select: {
          imageStorageObjectId: true,
          imageContentType: true,
          imageSizeBytes: true,
        },
      });
      if (
        !item?.imageStorageObjectId ||
        !item.imageContentType ||
        !item.imageSizeBytes
      ) {
        throw new HttpError(
          404,
          "PORTFOLIO_IMAGE_NOT_FOUND",
          "Изображение не найдено.",
        );
      }

      const { baseUrl, token } = requireStorage(storage);
      let stored: Response;
      try {
        stored = await fetcher(
          storageObjectUrl(baseUrl, item.imageStorageObjectId),
          { headers: { Authorization: `Bearer ${token}` } },
        );
      } catch {
        throw new HttpError(
          502,
          "FILE_STORAGE_UNAVAILABLE",
          "Изображение временно недоступно.",
        );
      }
      if (!stored.ok) {
        throw new HttpError(
          502,
          "FILE_DOWNLOAD_FAILED",
          "Изображение временно недоступно.",
        );
      }
      const bytes = Buffer.from(await stored.arrayBuffer());
      if (
        bytes.length === 0 ||
        bytes.length > MAX_IMAGE_BYTES ||
        BigInt(bytes.length) !== item.imageSizeBytes ||
        detectImageMime(bytes) !== item.imageContentType
      ) {
        throw new HttpError(
          502,
          "FILE_SIZE_MISMATCH",
          "Изображение получено не полностью.",
        );
      }
      response.setHeader("Content-Type", item.imageContentType);
      response.setHeader("Content-Length", String(bytes.length));
      response.setHeader("Content-Disposition", "inline");
      response.status(200).send(bytes);
    },
  );

  return router;
};
