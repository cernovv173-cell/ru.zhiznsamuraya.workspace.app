import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const templateParamsSchema = z.object({ templateId: z.uuid() });
const titleSchema = z.string().trim().min(1).max(120);
const taskTitlesSchema = z
  .array(z.string().trim().min(1).max(160))
  .min(1)
  .max(40);
const checkTitlesSchema = z
  .array(z.string().trim().min(1).max(200))
  .min(1)
  .max(40);
const stageTitlesSchema = z
  .array(z.string().trim().min(1).max(160))
  .max(20)
  .default([]);
const templateBodySchema = z.object({
  title: titleSchema,
  description: z.string().trim().max(500).default(""),
  taskTitles: taskTitlesSchema,
  checkTitles: checkTitlesSchema,
  stageTitles: stageTitlesSchema,
});
const templateUpdateSchema = z
  .object({
    title: titleSchema.optional(),
    description: z.string().trim().max(500).optional(),
    taskTitles: taskTitlesSchema.optional(),
    checkTitles: checkTitlesSchema.optional(),
    stageTitles: stageTitlesSchema.optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите поле для изменения.",
  );

const templateSelect = {
  id: true,
  title: true,
  description: true,
  taskTitles: true,
  checkTitles: true,
  stageTitles: true,
  createdAt: true,
  updatedAt: true,
} as const;

const hasUniqueError = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2002";

export const createProjectTemplatesRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.get("/templates", async (_request, response) => {
    const templates = await getProjectOperationsDatabase(
      database,
    ).workspaceProjectTemplate.findMany({
      select: templateSelect,
      orderBy: [{ title: "asc" }, { createdAt: "asc" }],
    });
    response.json({ templates });
  });

  router.post(
    "/templates",
    validateRequest({ body: templateBodySchema }),
    async (_request, response, next) => {
      try {
        const input = response.locals.input.body as z.infer<
          typeof templateBodySchema
        >;
        const template = await getProjectOperationsDatabase(
          database,
        ).workspaceProjectTemplate.create({
          data: input,
          select: templateSelect,
        });
        response.status(201).json({ template });
      } catch (error) {
        if (hasUniqueError(error)) {
          next(
            new HttpError(
              409,
              "TEMPLATE_TITLE_EXISTS",
              "Шаблон с таким названием уже существует.",
            ),
          );
          return;
        }
        next(error);
      }
    },
  );

  router.patch(
    "/templates/:templateId",
    validateRequest({
      params: templateParamsSchema,
      body: templateUpdateSchema,
    }),
    async (_request, response, next) => {
      const { templateId } = response.locals.input.params as z.infer<
        typeof templateParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof templateUpdateSchema
      >;
      try {
        const template = await getProjectOperationsDatabase(
          database,
        ).workspaceProjectTemplate.update({
          where: { id: templateId },
          data: input,
          select: templateSelect,
        });
        response.json({ template });
      } catch (error) {
        if (hasUniqueError(error)) {
          next(
            new HttpError(
              409,
              "TEMPLATE_TITLE_EXISTS",
              "Шаблон с таким названием уже существует.",
            ),
          );
          return;
        }
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2025"
        ) {
          next(new HttpError(404, "TEMPLATE_NOT_FOUND", "Шаблон не найден."));
          return;
        }
        next(error);
      }
    },
  );

  router.delete(
    "/templates/:templateId",
    validateRequest({ params: templateParamsSchema }),
    async (_request, response, next) => {
      const { templateId } = response.locals.input.params as z.infer<
        typeof templateParamsSchema
      >;
      try {
        await getProjectOperationsDatabase(
          database,
        ).workspaceProjectTemplate.delete({
          where: { id: templateId },
        });
        response.status(204).end();
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2025"
        ) {
          next(new HttpError(404, "TEMPLATE_NOT_FOUND", "Шаблон не найден."));
          return;
        }
        next(error);
      }
    },
  );

  return router;
};
