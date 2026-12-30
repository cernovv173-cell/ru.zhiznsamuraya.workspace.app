import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { hashAdminPassword } from "../auth/auth.security.js";

const userIdSchema = z.object({ userId: z.uuid() });
const roleSchema = z.enum(["EDITOR", "FINANCE", "VIEWER"]);
const newUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/u, "Используйте латиницу, цифры, точку, дефис или подчёркивание."),
  password: z.string().min(12).max(256),
  role: roleSchema,
});
const updateUserSchema = z
  .object({
    role: roleSchema.optional(),
    active: z.boolean().optional(),
    password: z.string().min(12).max(256).optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

export const createTeamRouter = ({
  database,
  ownerUsername,
}: {
  readonly database?: DatabaseClient;
  readonly ownerUsername: string;
}): Router => {
  const router = Router();
  const requireDatabase = () => {
    if (!database)
      throw new HttpError(
        503,
        "DATABASE_NOT_CONFIGURED",
        "Хранилище команды ещё не подключено.",
      );
    return database;
  };

  router.get("/team/users", async (_request, response) => {
    const users = await requireDatabase().workspaceAdminUser.findMany({
      select: { id: true, username: true, role: true, active: true, createdAt: true },
      orderBy: [{ createdAt: "asc" }, { username: "asc" }],
    });
    response.json({
      users: [
        {
          id: "environment-owner",
          username: ownerUsername,
          role: "OWNER",
          active: true,
          isEnvironmentOwner: true,
          createdAt: null,
        },
        ...users.map((user) => ({ ...user, isEnvironmentOwner: false })),
      ],
    });
  });

  router.post(
    "/team/users",
    validateRequest({ body: newUserSchema }),
    async (_request, response) => {
      const input = response.locals.input.body as z.infer<typeof newUserSchema>;
      if (input.username.toLowerCase() === ownerUsername.toLowerCase())
        throw new HttpError(409, "TEAM_USERNAME_EXISTS", "Это имя уже занято владельцем.");
      const credentials = hashAdminPassword(input.password);
      try {
        const user = await requireDatabase().workspaceAdminUser.create({
          data: { username: input.username, role: input.role, ...credentials },
          select: { id: true, username: true, role: true, active: true, createdAt: true },
        });
        response.status(201).json({ user: { ...user, isEnvironmentOwner: false } });
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2002"
        )
          throw new HttpError(409, "TEAM_USERNAME_EXISTS", "Пользователь с таким логином уже есть.");
        throw error;
      }
    },
  );

  router.patch(
    "/team/users/:userId",
    validateRequest({ params: userIdSchema, body: updateUserSchema }),
    async (_request, response) => {
      const { userId } = response.locals.input.params as z.infer<typeof userIdSchema>;
      const input = response.locals.input.body as z.infer<typeof updateUserSchema>;
      const { password, ...data } = input;
      const user = await requireDatabase().workspaceAdminUser.update({
        where: { id: userId },
        data: {
          ...data,
          ...(password ? hashAdminPassword(password) : {}),
        },
        select: { id: true, username: true, role: true, active: true, createdAt: true },
      }).catch((error: unknown) => {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2025"
        )
          throw new HttpError(404, "TEAM_USER_NOT_FOUND", "Пользователь не найден.");
        throw error;
      });
      response.json({ user: { ...user, isEnvironmentOwner: false } });
    },
  );

  return router;
};
