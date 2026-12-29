import { Router } from "express";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";

const clientParamsSchema = z.object({ clientId: z.uuid() });
const projectParamsSchema = z.object({ projectId: z.uuid() });
const confirmBodySchema = z.object({
  confirmName: z.string().trim().min(1).max(160),
});

const requireDatabase = (database?: DatabaseClient) => {
  if (!database) {
    throw new HttpError(
      503,
      "DATABASE_NOT_CONFIGURED",
      "Хранилище рабочей зоны ещё не подключено.",
    );
  }
  return database;
};

const hasDatabaseCode = (error: unknown, code: string) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === code;

export const createWorkspaceRecordDeletionRouter = ({
  database,
  storage,
  fetcher = fetch,
}: {
  readonly database?: DatabaseClient;
  readonly storage: AppConfig["storage"];
  readonly fetcher?: typeof fetch;
}): Router => {
  const router = Router();

  router.delete(
    "/clients/:clientId",
    validateRequest({ params: clientParamsSchema, body: confirmBodySchema }),
    async (_request, response) => {
      const { clientId } = response.locals.input.params as z.infer<
        typeof clientParamsSchema
      >;
      const { confirmName } = response.locals.input.body as z.infer<
        typeof confirmBodySchema
      >;
      const client = requireDatabase(database);

      try {
        await client.$transaction(async (transaction) => {
          const record = await transaction.workspaceClient.findUnique({
            where: { id: clientId },
            select: { id: true, name: true },
          });
          if (!record) {
            throw new HttpError(404, "CLIENT_NOT_FOUND", "Клиент не найден.");
          }
          if (record.name !== confirmName) {
            throw new HttpError(
              400,
              "CONFIRMATION_MISMATCH",
              "Введите имя клиента точно так, как оно указано в карточке.",
            );
          }

          const projectCount = await transaction.workspaceProject.count({
            where: { clientId },
          });
          if (projectCount > 0) {
            throw new HttpError(
              409,
              "CLIENT_HAS_PROJECTS",
              `Сначала удалите связанные проекты (${projectCount}). Клиента с проектами удалить нельзя.`,
            );
          }

          await transaction.workspaceClientInteraction.deleteMany({
            where: { clientId },
          });
          await transaction.workspaceClient.delete({ where: { id: clientId } });
        });
      } catch (error) {
        if (hasDatabaseCode(error, "P2003")) {
          throw new HttpError(
            409,
            "CLIENT_HAS_PROJECTS",
            "У клиента появились связанные записи. Удалите связанные проекты и повторите попытку.",
          );
        }
        throw error;
      }

      response.status(204).end();
    },
  );

  router.delete(
    "/projects/:projectId",
    validateRequest({ params: projectParamsSchema, body: confirmBodySchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const { confirmName } = response.locals.input.body as z.infer<
        typeof confirmBodySchema
      >;
      const client = requireDatabase(database);

      let storageObjectIds: string[];
      try {
        storageObjectIds = await client.$transaction(async (transaction) => {
          const project = await transaction.workspaceProject.findUnique({
            where: { id: projectId },
            select: {
              id: true,
              title: true,
              files: { select: { storageObjectId: true } },
            },
          });
          if (!project) {
            throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
          }
          if (project.title !== confirmName) {
            throw new HttpError(
              400,
              "CONFIRMATION_MISMATCH",
              "Введите название проекта точно так, как оно указано в карточке.",
            );
          }

          const objectIds = project.files.map((file) => file.storageObjectId);
          if (
            objectIds.length > 0 &&
            (!storage.apiUrl || !storage.projectToken)
          ) {
            throw new HttpError(
              503,
              "FILE_STORAGE_NOT_CONFIGURED",
              "Нельзя безопасно удалить проект: хранилище его файлов не подключено.",
            );
          }

          // Remove child rows explicitly: these records include financial history,
          // client approvals and portal access, and are intentionally not cascaded.
          await transaction.workspaceProjectPortalShare.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectPaymentStage.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectRegistrarCredential.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectNicRuCredential.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectApproval.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectFile.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectMaterial.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectChangeRequest.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectRenewal.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectEstimateItem.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectTask.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectCheck.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectContactInteraction.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectContact.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProjectWorkLog.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceExpense.deleteMany({
            where: { projectId },
          });
          await transaction.workspacePayment.deleteMany({
            where: { projectId },
          });
          await transaction.workspaceProject.delete({
            where: { id: projectId },
          });

          return objectIds;
        });
      } catch (error) {
        if (hasDatabaseCode(error, "P2003")) {
          throw new HttpError(
            409,
            "PROJECT_DELETE_BLOCKED",
            "Не удалось удалить все связанные записи проекта. Данные не изменены; обратитесь к администратору.",
          );
        }
        throw error;
      }

      let storageCleanupFailed = 0;
      if (
        storageObjectIds.length > 0 &&
        storage.apiUrl &&
        storage.projectToken
      ) {
        const baseUrl = `${storage.apiUrl.replace(/\/+$/u, "")}/objects`;
        const results = await Promise.all(
          storageObjectIds.map(async (objectId) => {
            try {
              const result = await fetcher(
                `${baseUrl}/${encodeURIComponent(objectId)}`,
                {
                  method: "DELETE",
                  headers: {
                    Authorization: `Bearer ${storage.projectToken}`,
                  },
                },
              );
              return result.ok || result.status === 404;
            } catch {
              return false;
            }
          }),
        );
        storageCleanupFailed = results.filter((result) => !result).length;
      }

      response.json({ deleted: true, storageCleanupFailed });
    },
  );

  return router;
};
