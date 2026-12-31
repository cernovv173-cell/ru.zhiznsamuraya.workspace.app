import { type RequestHandler, Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getActiveHolidayPortalPresentation } from "./homepage-announcement.routes.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const projectParamsSchema = z.object({ projectId: z.uuid() });
const createPortalSchema = z.object({
  expiresInDays: z.number().int().min(1).max(30).default(7),
});
const tokenSchema = z
  .string()
  .min(32)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/u);
const lookupSchema = z.object({ token: tokenSchema });
const downloadSchema = z.object({ token: tokenSchema, fileId: z.uuid() });
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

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

const fileUrl = (baseUrl: string, objectId: string) =>
  `${baseUrl}/${encodeURIComponent(objectId)}`;

const addPublicSecurityHeaders: RequestHandler = (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  next();
};

export const createProjectPortalAdminRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.post(
    "/projects/:projectId/portal",
    validateRequest({ params: projectParamsSchema, body: createPortalSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const { expiresInDays } = response.locals.input.body as z.infer<
        typeof createPortalSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project)
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");

      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(
        Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
      );
      await client.workspaceProjectPortalShare.upsert({
        where: { projectId },
        create: {
          projectId,
          tokenHash: hashToken(token),
          expiresAt,
        },
        update: {
          tokenHash: hashToken(token),
          expiresAt,
          revokedAt: null,
        },
      });
      response.setHeader("Cache-Control", "no-store");
      response.status(201).json({ token, expiresAt });
    },
  );

  router.delete(
    "/projects/:projectId/portal",
    validateRequest({ params: projectParamsSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const updated = await client.workspaceProjectPortalShare.updateMany({
        where: { projectId, tokenHash: { not: null }, revokedAt: null },
        data: { tokenHash: null, revokedAt: new Date() },
      });
      if (updated.count === 0) {
        const project = await client.workspaceProject.findUnique({
          where: { id: projectId },
          select: { id: true },
        });
        if (!project)
          throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      }
      response.status(204).end();
    },
  );

  return router;
};

export const createPublicProjectPortalRouter = ({
  database,
  storage,
  fetcher = fetch,
  now = () => new Date(),
}: {
  readonly database?: DatabaseClient;
  readonly storage: AppConfig["storage"];
  readonly fetcher?: typeof fetch;
  readonly now?: () => Date;
}): Router => {
  const router = Router();
  router.use(addPublicSecurityHeaders);

  router.post(
    "/lookup",
    validateRequest({ body: lookupSchema }),
    async (_request, response) => {
      const { token } = response.locals.input.body as z.infer<
        typeof lookupSchema
      >;
      const currentTime = now();
      const share = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectPortalShare.findFirst({
        where: {
          tokenHash: hashToken(token),
          revokedAt: null,
          expiresAt: { gt: currentTime },
        },
        select: {
          project: {
            select: {
              title: true,
              status: true,
              deadlineAt: true,
              nextAction: true,
              nextActionAt: true,
              stages: {
                select: { id: true, title: true, position: true, status: true },
                orderBy: [{ position: "asc" }, { createdAt: "asc" }],
              },
              totalKopecks: true,
              payments: {
                select: {
                  id: true,
                  kind: true,
                  amountKopecks: true,
                  paidAt: true,
                },
                orderBy: [{ paidAt: "desc" }, { id: "desc" }],
              },
              paymentStages: {
                select: {
                  id: true,
                  title: true,
                  amountKopecks: true,
                  dueAt: true,
                  payment: { select: { paidAt: true } },
                },
                orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
              },
              estimateItems: {
                select: { id: true, title: true, amountKopecks: true, position: true },
                orderBy: [{ position: "asc" }, { createdAt: "asc" }],
              },
              approvals: {
                where: { status: { not: "DRAFT" } },
                select: {
                  id: true,
                  title: true,
                  details: true,
                  status: true,
                  sentAt: true,
                  respondedAt: true,
                },
                orderBy: [{ sentAt: "desc" }, { createdAt: "desc" }],
              },
              materials: {
                select: {
                  id: true,
                  title: true,
                  details: true,
                  status: true,
                  requestedAt: true,
                  dueAt: true,
                  receivedAt: true,
                },
                orderBy: [{ dueAt: "asc" }, { requestedAt: "asc" }],
              },
              changeRequests: {
                where: { status: { in: ["AGREED", "COMPLETED"] } },
                select: {
                  id: true,
                  title: true,
                  description: true,
                  status: true,
                  extraCostKopecks: true,
                  extraDays: true,
                  createdAt: true,
                },
                orderBy: [{ createdAt: "asc" }],
              },
              files: {
                where: { clientVisible: true },
                select: {
                  id: true,
                  fileName: true,
                  contentType: true,
                  sizeBytes: true,
                  createdAt: true,
                },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              },
            },
          },
          expiresAt: true,
        },
      });
      if (!share)
        throw new HttpError(
          410,
          "PORTAL_LINK_EXPIRED",
          "Ссылка недействительна или срок её действия истёк.",
        );
      const payments = share.project.payments.map((payment) => ({
        id: payment.id,
        kind: payment.kind,
        amountKopecks: payment.amountKopecks.toString(),
        paidAt: payment.paidAt,
      }));
      const changeRequests = share.project.changeRequests.map((change) => ({
        id: change.id,
        title: change.title,
        description: change.description,
        status: change.status,
        extraCostKopecks: change.extraCostKopecks?.toString() ?? null,
        extraDays: change.extraDays,
        createdAt: change.createdAt,
      }));
      const totalKopecks =
        share.project.totalKopecks +
        share.project.changeRequests.reduce(
          (sum, change) => sum + (change.extraCostKopecks ?? 0n),
          0n,
        );
      const paidKopecks = share.project.payments.reduce(
        (sum, payment) => sum + payment.amountKopecks,
        0n,
      );
      const holiday = await getActiveHolidayPortalPresentation(
        database,
        currentTime,
      );
      response.json({
        holiday,
        project: {
          title: share.project.title,
          status: share.project.status,
          deadlineAt: share.project.deadlineAt,
          nextAction: share.project.nextAction,
          nextActionAt: share.project.nextActionAt,
          stages: share.project.stages.map((stage) => ({
            id: stage.id,
            title: stage.title,
            status: stage.status,
          })),
          totalKopecks: totalKopecks.toString(),
          paidKopecks: paidKopecks.toString(),
          balanceKopecks: (totalKopecks - paidKopecks > 0n
            ? totalKopecks - paidKopecks
            : 0n
          ).toString(),
          payments,
          paymentStages: share.project.paymentStages.map((stage) => ({
            id: stage.id,
            title: stage.title,
            amountKopecks: stage.amountKopecks.toString(),
            dueAt: stage.dueAt,
            paidAt: stage.payment?.paidAt ?? null,
          })),
          estimateItems: share.project.estimateItems.map((item) => ({
            id: item.id,
            title: item.title,
            amountKopecks: item.amountKopecks.toString(),
          })),
          approvals: share.project.approvals,
          materials: share.project.materials,
          changeRequests,
          files: share.project.files.map((file) => ({
            id: file.id,
            fileName: file.fileName,
            contentType: file.contentType,
            sizeBytes: file.sizeBytes.toString(),
            createdAt: file.createdAt,
          })),
        },
        expiresAt: share.expiresAt,
      });
    },
  );

  router.post(
    "/download",
    validateRequest({ body: downloadSchema }),
    async (_request, response) => {
      const { token, fileId } = response.locals.input.body as z.infer<
        typeof downloadSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const share = await client.workspaceProjectPortalShare.findFirst({
        where: {
          tokenHash: hashToken(token),
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { projectId: true },
      });
      if (!share)
        throw new HttpError(
          410,
          "PORTAL_LINK_EXPIRED",
          "Ссылка недействительна или срок её действия истёк.",
        );
      const file = await client.workspaceProjectFile.findFirst({
        where: {
          id: fileId,
          projectId: share.projectId,
          clientVisible: true,
        },
        select: {
          storageObjectId: true,
          fileName: true,
          contentType: true,
          sizeBytes: true,
        },
      });
      if (!file)
        throw new HttpError(404, "PORTAL_FILE_NOT_FOUND", "Файл не найден.");

      const { baseUrl, token: storageToken } = requireStorage(storage);
      let stored: Response;
      try {
        stored = await fetcher(fileUrl(baseUrl, file.storageObjectId), {
          headers: { Authorization: `Bearer ${storageToken}` },
        });
      } catch {
        throw new HttpError(
          502,
          "FILE_STORAGE_UNAVAILABLE",
          "Файл временно недоступен.",
        );
      }
      if (!stored.ok)
        throw new HttpError(
          502,
          "FILE_DOWNLOAD_FAILED",
          "Файл временно недоступен.",
        );
      const bytes = Buffer.from(await stored.arrayBuffer());
      if (BigInt(bytes.length) !== file.sizeBytes)
        throw new HttpError(
          502,
          "FILE_SIZE_MISMATCH",
          "Файл получен не полностью. Попробуйте ещё раз.",
        );
      const encodedName = encodeURIComponent(file.fileName).replaceAll(
        "'",
        "%27",
      );
      response.setHeader("Content-Type", file.contentType);
      response.setHeader("Content-Length", String(bytes.length));
      response.setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodedName}`,
      );
      response.status(200).send(bytes);
    },
  );

  return router;
};
