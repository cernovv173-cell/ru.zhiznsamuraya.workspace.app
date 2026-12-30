import express, { type Request, Router } from "express";
import { randomUUID } from "node:crypto";
import { basename, extname } from "node:path";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const projectParamsSchema = z.object({ projectId: z.uuid() });
const fileParamsSchema = z.object({ projectId: z.uuid(), fileId: z.uuid() });
const fileVisibilityBodySchema = z.object({ clientVisible: z.boolean() });
const contextTypes = [
  "PROJECT",
  "TASK",
  "MATERIAL",
  "APPROVAL",
  "CHECK",
  "PAYMENT",
] as const;
type ContextType = (typeof contextTypes)[number];

const fileSelect = {
  id: true,
  projectId: true,
  fileName: true,
  contentType: true,
  sizeBytes: true,
  caption: true,
  contextType: true,
  contextId: true,
  contextTitle: true,
  clientVisible: true,
  createdAt: true,
} as const;

const mimeByExtension: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".csv": "text/csv",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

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
      "INVALID_FILE_METADATA",
      "Проверьте название и описание файла.",
    );
  }
};

const safeFileName = (value: string) => {
  const normalized = basename(value.replaceAll("\\", "/"))
    .replace(/[\u0000-\u001f\u007f]/gu, "")
    .replace(/[<>:"|?*]/gu, "-")
    .trim();
  if (!normalized || normalized === "." || normalized === "..") {
    throw new HttpError(400, "INVALID_FILE_NAME", "Укажите название файла.");
  }
  return normalized.slice(0, 255);
};

const requireStorage = (storage: AppConfig["storage"]) => {
  if (!storage.apiUrl || !storage.projectToken) {
    throw new HttpError(
      503,
      "FILE_STORAGE_NOT_CONFIGURED",
      "Хранилище файлов ещё не подключено.",
    );
  }
  return {
    baseUrl: `${storage.apiUrl.replace(/\/+$/u, "")}/objects`,
    token: storage.projectToken,
  };
};

const extractObjectId = (body: unknown, response: Response): string | null => {
  const headerId = response.headers.get("x-amazi-object-id");
  const candidates: unknown[] = [headerId];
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

const resolveContext = async (
  database: DatabaseClient,
  projectId: string,
  contextType: ContextType,
  contextId: string | null,
): Promise<string> => {
  if (contextType === "PROJECT") {
    if (contextId)
      throw new HttpError(
        400,
        "INVALID_FILE_CONTEXT",
        "Для файла проекта не нужен идентификатор пункта.",
      );
    const project = await database.workspaceProject.findUnique({
      where: { id: projectId },
      select: { title: true },
    });
    if (!project)
      throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
    return project.title;
  }
  if (!contextId)
    throw new HttpError(
      400,
      "INVALID_FILE_CONTEXT",
      "Выберите пункт проекта для файла.",
    );

  if (contextType === "PAYMENT") {
    const payment = await database.workspacePayment.findFirst({
      where: { id: contextId, projectId },
      select: { id: true },
    });
    if (!payment)
      throw new HttpError(
        404,
        "FILE_CONTEXT_NOT_FOUND",
        "Поступление не найдено.",
      );
    return "Подтверждение оплаты";
  }

  const record =
    contextType === "TASK"
      ? await database.workspaceProjectTask.findFirst({
          where: { id: contextId, projectId },
          select: { title: true },
        })
      : contextType === "MATERIAL"
        ? await database.workspaceProjectMaterial.findFirst({
            where: { id: contextId, projectId },
            select: { title: true },
          })
        : contextType === "APPROVAL"
          ? await database.workspaceProjectApproval.findFirst({
              where: { id: contextId, projectId },
              select: { title: true },
            })
          : await database.workspaceProjectCheck.findFirst({
              where: { id: contextId, projectId },
              select: { title: true },
            });
  if (!record)
    throw new HttpError(
      404,
      "FILE_CONTEXT_NOT_FOUND",
      "Пункт проекта не найден.",
    );
  return record.title;
};

const fileUrl = (baseUrl: string, objectId: string) =>
  `${baseUrl}/${encodeURIComponent(objectId)}`;

export const createProjectFilesRouter = ({
  database,
  storage,
  fetcher = fetch,
}: {
  readonly database?: DatabaseClient;
  readonly storage: AppConfig["storage"];
  readonly fetcher?: typeof fetch;
}): Router => {
  const router = Router();

  router.get(
    "/projects/:projectId/files",
    validateRequest({ params: projectParamsSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const files = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectFile.findMany({
        where: { projectId },
        select: fileSelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      response.json({
        files: files.map((file) => ({
          ...file,
          sizeBytes: file.sizeBytes.toString(),
        })),
      });
    },
  );

  router.post(
    "/projects/:projectId/files",
    validateRequest({ params: projectParamsSchema }),
    express.raw({ type: "application/octet-stream", limit: MAX_FILE_BYTES }),
    async (request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project)
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
        throw new HttpError(400, "EMPTY_FILE", "Выберите непустой файл.");
      }

      const fileName = safeFileName(
        safeHeader(request, "x-project-file-name", 512),
      );
      const contentType = safeHeader(
        request,
        "x-project-file-content-type",
        160,
      ).toLowerCase();
      const extension = extname(fileName).toLowerCase();
      if (
        !mimeByExtension[extension] ||
        mimeByExtension[extension] !== contentType
      ) {
        throw new HttpError(
          415,
          "FILE_TYPE_NOT_ALLOWED",
          "Поддерживаются изображения PNG/JPG/WebP, PDF, текстовые файлы, таблицы и документы Office.",
        );
      }
      const caption = safeHeader(request, "x-project-file-caption", 500);
      const contextTypeValue =
        safeHeader(request, "x-project-file-context-type", 20) || "PROJECT";
      if (!contextTypes.includes(contextTypeValue as ContextType)) {
        throw new HttpError(
          400,
          "INVALID_FILE_CONTEXT",
          "Неизвестный пункт проекта.",
        );
      }
      const contextType = contextTypeValue as ContextType;
      if (
        contextType === "PAYMENT" &&
        (extension !== ".pdf" ||
          contentType !== "application/pdf" ||
          request.body.subarray(0, 5).toString("ascii") !== "%PDF-")
      ) {
        throw new HttpError(
          415,
          "PAYMENT_DOCUMENT_MUST_BE_PDF",
          "К поступлению можно прикрепить только настоящий PDF-файл.",
        );
      }
      const contextIdValue = safeHeader(
        request,
        "x-project-file-context-id",
        36,
      );
      const contextId = contextIdValue || null;
      if (contextId && !z.uuid().safeParse(contextId).success) {
        throw new HttpError(
          400,
          "INVALID_FILE_CONTEXT",
          "Неизвестный пункт проекта.",
        );
      }
      const contextTitle = await resolveContext(
        client,
        projectId,
        contextType,
        contextId,
      );
      const { baseUrl, token } = requireStorage(storage);
      const requestIdValue = request.header("x-project-upload-id");
      delete request.headers["x-project-upload-id"];
      const requestId =
        requestIdValue && z.uuid().safeParse(requestIdValue).success
          ? requestIdValue
          : randomUUID();

      let storageResponse: Response;
      try {
        storageResponse = await fetcher(baseUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/octet-stream",
            "Content-Length": String(request.body.length),
            "X-Amazi-Filename": encodeURIComponent(fileName),
            "X-Amazi-Content-Type": contentType,
            "X-Amazi-Request-Id": requestId,
          },
          body: Uint8Array.from(request.body),
        });
      } catch {
        throw new HttpError(
          502,
          "FILE_STORAGE_UNAVAILABLE",
          "Не удалось связаться с хранилищем файлов. Попробуйте ещё раз.",
        );
      }
      if (!storageResponse.ok) {
        throw new HttpError(
          502,
          "FILE_STORAGE_UPLOAD_FAILED",
          "Хранилище не приняло файл. Проверьте подключение и повторите попытку.",
        );
      }
      let storagePayload: unknown = null;
      try {
        storagePayload = await storageResponse.json();
      } catch {
        // Some storage responses return the object ID only in a response header.
      }
      const storageObjectId = extractObjectId(storagePayload, storageResponse);
      if (!storageObjectId) {
        throw new HttpError(
          502,
          "FILE_STORAGE_INVALID_RESPONSE",
          "Хранилище вернуло неожиданный ответ. Файл не добавлен в проект.",
        );
      }

      try {
        const file = await client.workspaceProjectFile.create({
          data: {
            projectId,
            storageObjectId,
            fileName,
            contentType,
            sizeBytes: BigInt(request.body.length),
            caption,
            contextType,
            contextId,
            contextTitle,
            clientVisible: false,
          },
          select: fileSelect,
        });
        response
          .status(201)
          .json({ file: { ...file, sizeBytes: file.sizeBytes.toString() } });
      } catch (error) {
        try {
          const alreadyLinked = await client.workspaceProjectFile.findUnique({
            where: { storageObjectId },
            select: { id: true },
          });
          if (!alreadyLinked) {
            await fetcher(fileUrl(baseUrl, storageObjectId), {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            });
          }
        } catch {
          // If the database outcome is uncertain, keep the object rather than
          // risk deleting one already referenced by a successful retry.
        }
        throw error;
      }
    },
  );

  router.get(
    "/projects/:projectId/files/:fileId/download",
    validateRequest({ params: fileParamsSchema }),
    async (_request, response) => {
      const { projectId, fileId } = response.locals.input.params as z.infer<
        typeof fileParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const file = await client.workspaceProjectFile.findFirst({
        where: { id: fileId, projectId },
        select: {
          storageObjectId: true,
          fileName: true,
          contentType: true,
          sizeBytes: true,
        },
      });
      if (!file) throw new HttpError(404, "FILE_NOT_FOUND", "Файл не найден.");
      const { baseUrl, token } = requireStorage(storage);
      let stored: Response;
      try {
        stored = await fetcher(fileUrl(baseUrl, file.storageObjectId), {
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        throw new HttpError(
          502,
          "FILE_STORAGE_UNAVAILABLE",
          "Не удалось получить файл из хранилища.",
        );
      }
      if (!stored.ok)
        throw new HttpError(
          502,
          "FILE_DOWNLOAD_FAILED",
          "Файл временно недоступен.",
        );
      const bytes = Buffer.from(await stored.arrayBuffer());
      if (BigInt(bytes.length) !== file.sizeBytes) {
        throw new HttpError(
          502,
          "FILE_SIZE_MISMATCH",
          "Файл получен не полностью. Попробуйте ещё раз.",
        );
      }
      const encodedName = encodeURIComponent(file.fileName).replaceAll(
        "'",
        "%27",
      );
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Content-Type", file.contentType);
      response.setHeader("Content-Length", String(bytes.length));
      response.setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodedName}`,
      );
      response.status(200).send(bytes);
    },
  );

  router.patch(
    "/projects/:projectId/files/:fileId/visibility",
    validateRequest({
      params: fileParamsSchema,
      body: fileVisibilityBodySchema,
    }),
    async (_request, response) => {
      const { projectId, fileId } = response.locals.input.params as z.infer<
        typeof fileParamsSchema
      >;
      const { clientVisible } = response.locals.input.body as z.infer<
        typeof fileVisibilityBodySchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await client.workspaceProjectFile.findFirst({
        where: { id: fileId, projectId },
        select: { contextType: true },
      });
      if (!existing)
        throw new HttpError(404, "FILE_NOT_FOUND", "Файл не найден.");
      if (existing.contextType === "PAYMENT" && clientVisible) {
        throw new HttpError(
          403,
          "PAYMENT_FILE_PRIVATE",
          "Подтверждения оплат всегда остаются внутренними.",
        );
      }
      const updated = await client.workspaceProjectFile.updateMany({
        where: { id: fileId, projectId },
        data: { clientVisible },
      });
      if (updated.count === 0)
        throw new HttpError(404, "FILE_NOT_FOUND", "Файл не найден.");
      const file = await client.workspaceProjectFile.findFirst({
        where: { id: fileId, projectId },
        select: fileSelect,
      });
      response.json({
        file: file && { ...file, sizeBytes: file.sizeBytes.toString() },
      });
    },
  );

  router.delete(
    "/projects/:projectId/files/:fileId",
    validateRequest({ params: fileParamsSchema }),
    async (_request, response) => {
      const { projectId, fileId } = response.locals.input.params as z.infer<
        typeof fileParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const file = await client.workspaceProjectFile.findFirst({
        where: { id: fileId, projectId },
        select: { id: true, storageObjectId: true },
      });
      if (!file) throw new HttpError(404, "FILE_NOT_FOUND", "Файл не найден.");
      const { baseUrl, token } = requireStorage(storage);
      let deleted: Response;
      try {
        deleted = await fetcher(fileUrl(baseUrl, file.storageObjectId), {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        throw new HttpError(
          502,
          "FILE_STORAGE_UNAVAILABLE",
          "Не удалось удалить файл из хранилища.",
        );
      }
      if (!deleted.ok && deleted.status !== 404) {
        throw new HttpError(
          502,
          "FILE_DELETE_FAILED",
          "Хранилище не удалило файл. Запись в проекте сохранена.",
        );
      }
      await client.workspaceProjectFile.delete({ where: { id: file.id } });
      response.status(204).end();
    },
  );

  return router;
};
