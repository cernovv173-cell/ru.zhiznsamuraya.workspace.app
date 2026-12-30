import { Router } from "express";
import { randomUUID, timingSafeEqual } from "node:crypto";

import type { AppConfig } from "../../lib/config.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { requestMaxApi } from "./max-bot-client.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";
import {
  type MaxMessage,
  buildMaxFaqAnswer,
  buildMaxFaqMenu,
  buildMaxMainMenu,
  buildMaxProjectChoices,
  buildMaxUnlinkedMessage,
} from "./project-portal.max.content.js";
import {
  MAX_API_ORIGIN,
  clientKey,
  getRecord,
  getString,
  getWebhookSecret,
  linkRequestKey,
  noStore,
  pairKey,
  tokenSchema,
  userKey,
} from "./project-portal.max.shared.js";

const getIdentifier = (value: unknown) => {
  if (typeof value === "string") return value;
  return typeof value === "number" && Number.isSafeInteger(value)
    ? String(value)
    : "";
};

const getUpdateUserId = (update: Record<string, unknown>) => {
  const callback = getRecord(update.callback);
  const callbackUser = getRecord(callback?.user);
  const message = getRecord(update.message);
  const sender = getRecord(message?.sender);
  const user = getRecord(update.user);
  return getIdentifier(
    user?.user_id ??
      callbackUser?.user_id ??
      callback?.user_id ??
      sender?.user_id ??
      update.user_id,
  );
};

const getCallbackId = (update: Record<string, unknown>) => {
  const callback = getRecord(update.callback);
  const value = callback?.callback_id ?? update.callback_id;
  const identifier = getIdentifier(value);
  return identifier.length > 0 && identifier.length <= 256 ? identifier : null;
};

const getCallbackPayload = (update: Record<string, unknown>) => {
  const callback = getRecord(update.callback);
  return getString(callback, "payload") ?? getString(update, "payload") ?? "";
};

const getMessageText = (update: Record<string, unknown>) => {
  const message = getRecord(update.message);
  const body = getRecord(message?.body);
  const value = body?.text ?? message?.text ?? update.text;
  return typeof value === "string" ? value.trim() : "";
};

const isBotMessage = (update: Record<string, unknown>) => {
  const message = getRecord(update.message);
  const sender = getRecord(message?.sender);
  return sender?.is_bot === true || sender?.isBot === true;
};

const getLinkedClientId = async (
  client: DatabaseClient,
  userId: string,
): Promise<string | null> => {
  const reverseLink = await client.appSetting.findUnique({
    where: { key: userKey(userId) },
    select: { value: true },
  });
  const clientId = getString(reverseLink?.value, "clientId");
  if (!clientId) return null;
  const clientLink = await client.appSetting.findUnique({
    where: { key: clientKey(clientId) },
    select: { value: true },
  });
  return getString(clientLink?.value, "maxUserId") === userId ? clientId : null;
};

const withMenuBack = (text: string): MaxMessage => ({
  text,
  attachments: [
    {
      type: "inline_keyboard",
      payload: {
        buttons: [
          [{ type: "callback", text: "Главное меню", payload: "menu" }],
        ],
      },
    },
  ],
});

type RequestMaxApi = typeof requestMaxApi;

type PublicWebhookOptions = {
  readonly database?: DatabaseClient;
  readonly config: Pick<AppConfig, "auth" | "max" | "publicUrl">;
  readonly maxApiRequest?: RequestMaxApi;
};

export const createPublicMaxPortalWebhookRouter = ({
  database,
  config,
  maxApiRequest = requestMaxApi,
}: PublicWebhookOptions): Router => {
  const router = Router();
  router.use(noStore);

  const sendMessage = async (userId: string, message: MaxMessage) => {
    const messageUrl = new URL("/messages", MAX_API_ORIGIN);
    messageUrl.searchParams.set("user_id", userId);
    await maxApiRequest({
      config: config.max,
      method: "POST",
      path: `${messageUrl.pathname}${messageUrl.search}`,
      body: message,
    });
  };

  const respond = async (
    update: Record<string, unknown>,
    userId: string,
    message: MaxMessage,
  ) => {
    const callbackId = getCallbackId(update);
    if (!callbackId) {
      await sendMessage(userId, message);
      return;
    }
    const answerUrl = new URL("/answers", MAX_API_ORIGIN);
    answerUrl.searchParams.set("callback_id", callbackId);
    await maxApiRequest({
      config: config.max,
      method: "POST",
      path: `${answerUrl.pathname}${answerUrl.search}`,
      body: { message },
    });
  };

  const linkRequestMenu = async (userId: string): Promise<MaxMessage> => {
    const client = getProjectOperationsDatabase(database);
    const linkedClientId = await getLinkedClientId(client, userId);
    if (!linkedClientId) return buildMaxUnlinkedMessage(config.publicUrl);
    const projects = await client.workspaceProject.findMany({
      where: { clientId: linkedClientId },
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    });
    return buildMaxProjectChoices(projects, config.publicUrl);
  };

  const handleCallback = async (
    update: Record<string, unknown>,
    userId: string,
  ) => {
    const action = getCallbackPayload(update);
    if (action === "menu") {
      const linked = Boolean(
        await getLinkedClientId(getProjectOperationsDatabase(database), userId),
      );
      await respond(update, userId, buildMaxMainMenu(config.publicUrl, linked));
      return;
    }
    if (action === "faq") {
      await respond(update, userId, buildMaxFaqMenu());
      return;
    }
    if (action.startsWith("faq:")) {
      const answer = buildMaxFaqAnswer(action.slice("faq:".length));
      await respond(update, userId, answer ?? buildMaxFaqMenu());
      return;
    }
    if (action === "request_link") {
      await respond(update, userId, await linkRequestMenu(userId));
      return;
    }
    if (action.startsWith("request_project:")) {
      const projectId = action.slice("request_project:".length);
      if (!/^[0-9a-f-]{36}$/iu.test(projectId)) {
        await respond(
          update,
          userId,
          withMenuBack(
            "Не удалось распознать проект. Откройте меню и попробуйте ещё раз.",
          ),
        );
        return;
      }
      const client = getProjectOperationsDatabase(database);
      const linkedClientId = await getLinkedClientId(client, userId);
      if (!linkedClientId) {
        await respond(
          update,
          userId,
          buildMaxUnlinkedMessage(config.publicUrl),
        );
        return;
      }
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true, clientId: true, title: true },
      });
      if (!project || project.clientId !== linkedClientId) {
        await respond(
          update,
          userId,
          withMenuBack(
            "Этот проект не связан с вашим доступом. Попросите администратора проверить приглашение.",
          ),
        );
        return;
      }

      const key = linkRequestKey(project.id);
      const existingRequest = await client.appSetting.findUnique({
        where: { key },
        select: { value: true },
      });
      const existingValue = getRecord(existingRequest?.value);
      const existingRequestedAt = getString(existingValue, "requestedAt");
      const existingRequestId = getString(existingValue, "requestId");
      if (!existingRequestedAt || !existingRequestId) {
        const requestedAt = new Date().toISOString();
        await client.appSetting.upsert({
          where: { key },
          create: {
            key,
            value: { requestId: randomUUID(), requestedAt },
          },
          update: {
            value: { requestId: randomUUID(), requestedAt },
          },
        });
      }
      await respond(
        update,
        userId,
        withMenuBack(
          existingRequestedAt && existingRequestId
            ? `Запрос по проекту «${project.title}» уже передан администратору. Новая ссылка появится здесь после отправки.`
            : `Запрос на новую временную ссылку по проекту «${project.title}» передан администратору. Доступ не открывается автоматически — дождитесь сообщения со ссылкой.`,
        ),
      );
      return;
    }

    const linked = Boolean(
      await getLinkedClientId(getProjectOperationsDatabase(database), userId),
    );
    await respond(
      update,
      userId,
      buildMaxMainMenu(
        config.publicUrl,
        linked,
        "Выберите действие в меню ниже.",
      ),
    );
  };

  const handleBotStarted = async (
    update: Record<string, unknown>,
    userId: string,
  ) => {
    const payload =
      getString(update, "payload") ?? getString(update, "start_payload") ?? "";
    if (!tokenSchema.safeParse(payload).success) {
      const linked = Boolean(
        await getLinkedClientId(getProjectOperationsDatabase(database), userId),
      );
      const intro = payload
        ? linked
          ? "MAX уже привязан к вашему проекту."
          : "Приглашение для привязки устарело или недействительно. Попросите администратора прислать новое."
        : undefined;
      await sendMessage(
        userId,
        buildMaxMainMenu(config.publicUrl, linked, intro),
      );
      return;
    }

    const client = getProjectOperationsDatabase(database);
    const key = pairKey(payload);
    const pending = await client.appSetting.findUnique({
      where: { key },
      select: { value: true },
    });
    const pendingValue = getRecord(pending?.value);
    const linkedClientId = getString(pendingValue, "clientId");
    const expiresAt = getString(pendingValue, "expiresAt");
    if (
      !linkedClientId ||
      !expiresAt ||
      Number.isNaN(Date.parse(expiresAt)) ||
      new Date(expiresAt) <= new Date()
    ) {
      const alreadyLinked = Boolean(await getLinkedClientId(client, userId));
      await sendMessage(
        userId,
        buildMaxMainMenu(
          config.publicUrl,
          alreadyLinked,
          alreadyLinked
            ? "MAX уже привязан к вашему проекту."
            : "Приглашение для привязки устарело или недействительно. Попросите администратора прислать новое.",
        ),
      );
      return;
    }

    const linked = await client.$transaction(async (transaction) => {
      const [currentPending, existingUser] = await Promise.all([
        transaction.appSetting.findUnique({
          where: { key },
          select: { value: true },
        }),
        transaction.appSetting.findUnique({
          where: { key: userKey(userId) },
          select: { value: true },
        }),
      ]);
      const currentValue = getRecord(currentPending?.value);
      const existingClientId = getString(existingUser?.value, "clientId");
      const currentExpiry = getString(currentValue, "expiresAt");
      if (
        getString(currentValue, "clientId") !== linkedClientId ||
        !currentExpiry ||
        new Date(currentExpiry) <= new Date() ||
        (existingClientId && existingClientId !== linkedClientId)
      ) {
        await transaction.appSetting.deleteMany({ where: { key } });
        return false;
      }

      const previousClient = await transaction.appSetting.findUnique({
        where: { key: clientKey(linkedClientId) },
        select: { value: true },
      });
      const previousUserId = getString(previousClient?.value, "maxUserId");
      if (previousUserId && previousUserId !== userId) {
        await transaction.appSetting.deleteMany({
          where: { key: userKey(previousUserId) },
        });
      }
      const now = new Date().toISOString();
      await transaction.appSetting.upsert({
        where: { key: clientKey(linkedClientId) },
        create: {
          key: clientKey(linkedClientId),
          value: { maxUserId: userId, linkedAt: now },
        },
        update: { value: { maxUserId: userId, linkedAt: now } },
      });
      await transaction.appSetting.upsert({
        where: { key: userKey(userId) },
        create: { key: userKey(userId), value: { clientId: linkedClientId } },
        update: { value: { clientId: linkedClientId } },
      });
      await transaction.appSetting.deleteMany({ where: { key } });
      return true;
    });

    const linkedAfterStart =
      linked || Boolean(await getLinkedClientId(client, userId));
    await sendMessage(
      userId,
      buildMaxMainMenu(
        config.publicUrl,
        linkedAfterStart,
        linked
          ? "MAX подключён к проекту."
          : "MAX уже привязан к вашему проекту.",
      ),
    );
  };

  router.post("/max/webhook", async (request, response) => {
    const secret = getWebhookSecret(config);
    const supplied = request.get("x-max-bot-api-secret") ?? "";
    const expectedBytes = Buffer.from(secret);
    const suppliedBytes = Buffer.from(supplied);
    if (
      suppliedBytes.length !== expectedBytes.length ||
      !timingSafeEqual(suppliedBytes, expectedBytes)
    ) {
      throw new HttpError(401, "MAX_WEBHOOK_UNAUTHORIZED", "Нет доступа.");
    }

    const update = getRecord(request.body);
    if (!update) {
      response.status(200).json({ ok: true });
      return;
    }
    const userId = getUpdateUserId(update);
    if (!/^\d{1,32}$/u.test(userId)) {
      response.status(200).json({ ok: true });
      return;
    }

    if (update.update_type === "bot_started") {
      await handleBotStarted(update, userId);
    } else if (update.update_type === "message_callback") {
      await handleCallback(update, userId);
    } else if (
      update.update_type === "message_created" &&
      !isBotMessage(update)
    ) {
      const text = getMessageText(update).toLocaleLowerCase("ru-RU");
      if (/^\/?(?:start|menu|меню)$/iu.test(text)) {
        const linked = Boolean(
          await getLinkedClientId(
            getProjectOperationsDatabase(database),
            userId,
          ),
        );
        await sendMessage(userId, buildMaxMainMenu(config.publicUrl, linked));
      } else if (/^(?:faq|вопросы|частые вопросы)$/iu.test(text)) {
        await sendMessage(userId, buildMaxFaqMenu());
      } else if (/(?:ссылк|доступ к проекту)/iu.test(text)) {
        await sendMessage(userId, await linkRequestMenu(userId));
      } else {
        const linked = Boolean(
          await getLinkedClientId(
            getProjectOperationsDatabase(database),
            userId,
          ),
        );
        await sendMessage(
          userId,
          buildMaxMainMenu(
            config.publicUrl,
            linked,
            "Выберите действие в меню ниже.",
          ),
        );
      }
    }

    response.status(200).json({ ok: true });
  });

  return router;
};
