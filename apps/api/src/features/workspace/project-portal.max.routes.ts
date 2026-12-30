import { Router } from "express";
import { randomBytes } from "node:crypto";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import {
  requireAdmin,
  requireWorkspaceRole,
} from "../auth/auth.security.js";
import { readMaxJson, requestMaxApi } from "./max-bot-client.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";
import {
  MAX_API_ORIGIN,
  REQUIRED_MAX_UPDATE_TYPES,
  WEBHOOK_SETTING_KEY,
  clientKey,
  getRecord,
  getString,
  getWebhookSecret,
  hash,
  linkRequestKey,
  noStore,
  pairKey,
  tokenSchema,
  userKey,
} from "./project-portal.max.shared.js";

const projectParamsSchema = z.object({ projectId: z.uuid() });
const sendSchema = z.object({ token: tokenSchema });
const getCallbackUrl = (publicUrl: string) =>
  new URL("/api/public/portals/max/webhook", publicUrl).toString();
const tokenFingerprint = (token: string) => hash(token);

const parseSubscriptionList = (
  value: unknown,
): Array<Record<string, unknown>> => {
  if (Array.isArray(value))
    return value.map(getRecord).filter(Boolean) as Array<
      Record<string, unknown>
    >;
  const record = getRecord(value);
  if (Array.isArray(record?.subscriptions)) {
    return record.subscriptions.map(getRecord).filter(Boolean) as Array<
      Record<string, unknown>
    >;
  }
  throw new HttpError(
    502,
    "MAX_INVALID_RESPONSE",
    "MAX вернул список подключений в неожиданном формате.",
  );
};

const getExistingWebhook = async (
  database: DatabaseClient,
  callbackUrl: string,
) => {
  const setting = await database.appSetting.findUnique({
    where: { key: WEBHOOK_SETTING_KEY },
    select: { value: true },
  });
  const value = getRecord(setting?.value);
  return {
    matches: value?.callbackUrl === callbackUrl,
    tokenFingerprint:
      typeof value?.tokenFingerprint === "string"
        ? value.tokenFingerprint
        : null,
    botUsername:
      typeof value?.botUsername === "string" ? value.botUsername : null,
    updateTypes: Array.isArray(value?.updateTypes)
      ? value.updateTypes.filter(
          (updateType): updateType is string => typeof updateType === "string",
        )
      : [],
  };
};

export const createProjectPortalMaxAdminRouter = ({
  database,
  config,
  maxApiRequest = requestMaxApi,
}: {
  readonly database?: DatabaseClient;
  readonly config: Pick<AppConfig, "auth" | "max" | "publicUrl">;
  readonly maxApiRequest?: typeof requestMaxApi;
}): Router => {
  const router = Router();
  router.use(
    noStore,
    requireAdmin(config.auth, database),
    requireWorkspaceRole(),
  );

  router.get(
    "/projects/:projectId/portal/max/status",
    validateRequest({ params: projectParamsSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { clientId: true },
      });
      if (!project)
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");

      const callbackUrl = config.publicUrl
        ? getCallbackUrl(config.publicUrl)
        : null;
      const webhook = callbackUrl
        ? await getExistingWebhook(client, callbackUrl)
        : null;
      const [link, linkRequest] = await Promise.all([
        client.appSetting.findUnique({
          where: { key: clientKey(project.clientId) },
          select: { value: true },
        }),
        client.appSetting.findUnique({
          where: { key: linkRequestKey(projectId) },
          select: { value: true },
        }),
      ]);
      const requestedAt = getString(linkRequest?.value, "requestedAt");
      response.json({
        configured: Boolean(
          config.max.botToken && config.max.proxyUrl && config.max.proxyKey,
        ),
        publicEndpointReady: Boolean(
          callbackUrl && new URL(callbackUrl).protocol === "https:",
        ),
        webhookReady: Boolean(
          webhook?.matches &&
          webhook.tokenFingerprint ===
            (config.max.botToken
              ? tokenFingerprint(config.max.botToken)
              : null) &&
          REQUIRED_MAX_UPDATE_TYPES.every((updateType) =>
            webhook.updateTypes.includes(updateType),
          ),
        ),
        botUsername: webhook?.botUsername ?? null,
        linked: Boolean(getString(link?.value, "maxUserId")),
        linkRequest: requestedAt ? { requestedAt } : null,
      });
    },
  );

  router.post("/max/webhook/setup", async (_request, response) => {
    if (!config.publicUrl || new URL(config.publicUrl).protocol !== "https:") {
      throw new HttpError(
        503,
        "MAX_PUBLIC_ENDPOINT_NOT_CONFIGURED",
        "Для привязки MAX нужен опубликованный HTTPS-адрес API.",
      );
    }
    if (!config.max.botToken || !config.max.proxyUrl || !config.max.proxyKey) {
      throw new HttpError(
        503,
        "MAX_NOT_CONFIGURED",
        "Для MAX ещё не настроено защищённое подключение.",
      );
    }

    const client = getProjectOperationsDatabase(database);
    const callbackUrl = getCallbackUrl(config.publicUrl);
    const fingerprint = tokenFingerprint(config.max.botToken);
    const existing = await getExistingWebhook(client, callbackUrl);
    if (existing.matches && existing.tokenFingerprint !== fingerprint) {
      throw new HttpError(
        409,
        "MAX_WEBHOOK_TOKEN_CHANGED",
        "Обработчик MAX уже зарегистрирован, но его токен изменился. Приложение не перезаписывало существующую настройку.",
      );
    }

    let username = existing.matches ? (existing.botUsername ?? "") : "";
    if (!existing.matches) {
      const subscriptions = parseSubscriptionList(
        await readMaxJson(
          await maxApiRequest({
            config: config.max,
            method: "GET",
            path: "/subscriptions",
          }),
        ),
      );
      const sameUrl = subscriptions.find((subscription) =>
        Object.values(subscription).some((value) => value === callbackUrl),
      );
      if (sameUrl) {
        throw new HttpError(
          409,
          "MAX_WEBHOOK_ALREADY_EXISTS",
          "У этого бота уже есть обработчик по этому адресу, созданный вне приложения. Его не менял.",
        );
      }
    }

    if (!username) {
      const bot = getRecord(
        await readMaxJson(
          await maxApiRequest({
            config: config.max,
            method: "GET",
            path: "/me",
          }),
        ),
      );
      username =
        typeof bot?.username === "string"
          ? bot.username.replace(/^@/u, "")
          : "";
    }
    if (!/^[A-Za-z0-9_.-]{1,64}$/u.test(username)) {
      throw new HttpError(
        502,
        "MAX_BOT_USERNAME_MISSING",
        "MAX не вернул имя бота, необходимое для ссылки привязки.",
      );
    }

    const secret = getWebhookSecret(config);
    const updatedAt = new Date().toISOString();
    await maxApiRequest({
      config: config.max,
      method: "POST",
      path: "/subscriptions",
      body: {
        url: callbackUrl,
        update_types: [...REQUIRED_MAX_UPDATE_TYPES],
        secret,
      },
    });
    await client.appSetting.upsert({
      where: { key: WEBHOOK_SETTING_KEY },
      create: {
        key: WEBHOOK_SETTING_KEY,
        value: {
          callbackUrl,
          tokenFingerprint: fingerprint,
          botUsername: username,
          updateTypes: [...REQUIRED_MAX_UPDATE_TYPES],
          updatedAt,
        },
      },
      update: {
        value: {
          callbackUrl,
          tokenFingerprint: fingerprint,
          botUsername: username,
          updateTypes: [...REQUIRED_MAX_UPDATE_TYPES],
          updatedAt,
        },
      },
    });
    response.json({ ready: true, botUsername: username });
  });

  router.post(
    "/projects/:projectId/portal/max/pairing",
    validateRequest({ params: projectParamsSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { clientId: true },
      });
      if (!project)
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      const callbackUrl = config.publicUrl
        ? getCallbackUrl(config.publicUrl)
        : null;
      const webhook = callbackUrl
        ? await getExistingWebhook(client, callbackUrl)
        : null;
      if (
        !config.max.botToken ||
        !config.max.proxyUrl ||
        !config.max.proxyKey ||
        !webhook?.matches ||
        webhook.tokenFingerprint !== tokenFingerprint(config.max.botToken) ||
        !webhook.botUsername
      ) {
        throw new HttpError(
          409,
          "MAX_WEBHOOK_NOT_READY",
          "Сначала подключите MAX-бота в настройках доступа.",
        );
      }

      const payload = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      await client.appSetting.create({
        data: {
          key: pairKey(payload),
          value: {
            clientId: project.clientId,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });
      const username = webhook.botUsername.replace(/^@/u, "");
      const link = new URL(
        `/${encodeURIComponent(username)}`,
        "https://max.ru",
      );
      link.searchParams.set("start", payload);
      response.status(201).json({ link: link.toString(), expiresAt });
    },
  );

  router.post(
    "/projects/:projectId/portal/max/send",
    validateRequest({ params: projectParamsSchema, body: sendSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const { token } = response.locals.input.body as z.infer<
        typeof sendSchema
      >;
      if (!config.publicUrl || !config.max.botToken) {
        throw new HttpError(
          503,
          "MAX_NOT_CONFIGURED",
          "Для MAX ещё не настроено защищённое подключение.",
        );
      }
      const client = getProjectOperationsDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true, clientId: true, title: true },
      });
      if (!project)
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      const share = await client.workspaceProjectPortalShare.findFirst({
        where: {
          projectId,
          tokenHash: hash(token),
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { expiresAt: true },
      });
      if (!share)
        throw new HttpError(
          410,
          "PORTAL_LINK_EXPIRED",
          "Создайте новую действующую ссылку перед отправкой.",
        );
      const recipient = await client.appSetting.findUnique({
        where: { key: clientKey(project.clientId) },
        select: { value: true },
      });
      const userId = getString(recipient?.value, "maxUserId");
      if (!userId || !/^\d{1,32}$/u.test(userId)) {
        throw new HttpError(
          409,
          "MAX_CLIENT_NOT_LINKED",
          "Клиент ещё не привязал MAX-бота к проекту.",
        );
      }

      const reverseLink = await client.appSetting.findUnique({
        where: { key: userKey(userId) },
        select: { value: true },
      });
      if (getString(reverseLink?.value, "clientId") !== project.clientId) {
        throw new HttpError(
          409,
          "MAX_CLIENT_NOT_LINKED",
          "Клиент ещё не привязал MAX-бота к проекту.",
        );
      }
      const requestSettingKey = linkRequestKey(project.id);
      const pendingRequest = await client.appSetting.findUnique({
        where: { key: requestSettingKey },
        select: { value: true },
      });
      const pendingValue = getRecord(pendingRequest?.value);
      const pendingRequestVersion =
        getString(pendingValue, "requestId") ??
        getString(pendingValue, "requestedAt");
      const portalUrl = new URL("/portal", config.publicUrl);
      portalUrl.hash = token;
      const message = `Ссылка на проект «${project.title}» (только просмотр, действует до ${share.expiresAt.toLocaleDateString("ru-RU")}): ${portalUrl.toString()}`;
      const messageUrl = new URL("/messages", MAX_API_ORIGIN);
      messageUrl.searchParams.set("user_id", userId);
      await maxApiRequest({
        config: config.max,
        method: "POST",
        path: `${messageUrl.pathname}${messageUrl.search}`,
        body: { text: message },
      });
      if (pendingRequestVersion) {
        const latestRequest = await client.appSetting.findUnique({
          where: { key: requestSettingKey },
          select: { value: true },
        });
        const latestValue = getRecord(latestRequest?.value);
        const latestRequestVersion =
          getString(latestValue, "requestId") ??
          getString(latestValue, "requestedAt");
        if (latestRequestVersion === pendingRequestVersion) {
          await client.appSetting.deleteMany({
            where: { key: requestSettingKey },
          });
        }
      }
      response.status(202).json({ sent: true });
    },
  );

  router.delete(
    "/projects/:projectId/portal/max",
    validateRequest({ params: projectParamsSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { clientId: true },
      });
      if (!project)
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      const link = await client.appSetting.findUnique({
        where: { key: clientKey(project.clientId) },
        select: { value: true },
      });
      const userId = getString(link?.value, "maxUserId");
      if (userId) {
        await client.$transaction(async (transaction) => {
          await transaction.appSetting.deleteMany({
            where: { key: clientKey(project.clientId) },
          });
          const reverseLink = await transaction.appSetting.findUnique({
            where: { key: userKey(userId) },
            select: { value: true },
          });
          if (getString(reverseLink?.value, "clientId") === project.clientId) {
            await transaction.appSetting.deleteMany({
              where: { key: userKey(userId) },
            });
          }
        });
      }
      response.status(204).end();
    },
  );

  return router;
};

export { createPublicMaxPortalWebhookRouter } from "./project-portal.max.webhook.js";
