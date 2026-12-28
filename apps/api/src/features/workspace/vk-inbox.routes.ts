import { Router } from "express";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";

type VkApiOptions = {
  readonly vk: AppConfig["vk"];
  readonly storage?: AppConfig["storage"];
  readonly fetcher?: typeof fetch;
};

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const safeInteger = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) ? value : null;

const textValue = (value: unknown, maxLength: number): string =>
  typeof value === "string" ? value.slice(0, maxLength) : "";

const peerParamsSchema = z.object({
  peerId: z.coerce
    .number()
    .int()
    .refine((value) => Number.isSafeInteger(value) && value !== 0),
});

const createVkApiClient = (vk: AppConfig["vk"], fetcher: typeof fetch) => {
  const getCredentials = () => {
    if (!vk.communityAccessToken || !vk.communityId) {
      throw new HttpError(
        503,
        "VK_NOT_CONFIGURED",
        "Подключение ВКонтакте ещё не настроено.",
      );
    }
    return {
      token: vk.communityAccessToken,
      communityId: vk.communityId,
    };
  };

  const call = async (method: string, parameters: Record<string, string>) => {
    const { token } = getCredentials();
    const body = new URLSearchParams({
      ...parameters,
      access_token: token,
      v: "5.199",
    });

    let payload: unknown;
    let response: Response;
    try {
      response = await fetcher(`https://api.vk.com/method/${method}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body,
        signal: AbortSignal.timeout(12_000),
      });
      payload = await response.json();
    } catch {
      throw new HttpError(
        502,
        "VK_UNAVAILABLE",
        "Не удалось получить ответ от ВКонтакте. Попробуйте позже.",
      );
    }

    if (!response.ok || !isObject(payload) || !isObject(payload.response)) {
      throw new HttpError(
        502,
        "VK_REQUEST_FAILED",
        "ВКонтакте отклонил запрос. Проверьте доступ ключа к сообщениям сообщества.",
      );
    }

    return payload.response;
  };

  return { call, getCredentials };
};

const mapConversations = (response: JsonObject) => {
  const profiles = Array.isArray(response.profiles) ? response.profiles : [];
  const groups = Array.isArray(response.groups) ? response.groups : [];
  const profileNames = new Map<number, string>();
  const groupNames = new Map<number, string>();

  for (const profile of profiles) {
    if (!isObject(profile)) continue;
    const id = safeInteger(profile.id);
    const name =
      `${textValue(profile.first_name, 100)} ${textValue(profile.last_name, 100)}`.trim();
    if (id !== null && name) profileNames.set(id, name);
  }
  for (const group of groups) {
    if (!isObject(group)) continue;
    const id = safeInteger(group.id);
    const name = textValue(group.name, 160).trim();
    if (id !== null && name) groupNames.set(id, name);
  }

  const items = Array.isArray(response.items) ? response.items : [];
  const conversations = items.flatMap((item) => {
    if (!isObject(item)) return [];
    const conversation = isObject(item.conversation) ? item.conversation : {};
    const peer = isObject(conversation.peer) ? conversation.peer : {};
    const peerId = safeInteger(peer.id);
    if (peerId === null || peerId === 0) return [];

    const peerType = textValue(peer.type, 20);
    const chatSettings = isObject(conversation.chat_settings)
      ? conversation.chat_settings
      : {};
    const titleFromChat = textValue(chatSettings.title, 160).trim();
    const displayName =
      (peerType === "chat" && titleFromChat) ||
      (peerType === "group" && groupNames.get(Math.abs(peerId))) ||
      (peerType === "user" && profileNames.get(peerId)) ||
      `Диалог ${peerId}`;

    const lastMessage = isObject(item.last_message) ? item.last_message : {};
    const attachments = Array.isArray(lastMessage.attachments)
      ? lastMessage.attachments
      : [];
    const preview = textValue(lastMessage.text, 400);
    const date = safeInteger(lastMessage.date) ?? 0;
    const unreadCount = safeInteger(conversation.unread_count) ?? 0;

    return [
      {
        peerId,
        peerType,
        displayName,
        unreadCount: Math.max(0, unreadCount),
        lastMessage: {
          text: preview || (attachments.length > 0 ? "Вложение" : "Сообщение"),
          date,
          hasAttachment: attachments.length > 0,
        },
      },
    ];
  });

  return conversations;
};

const mapMessages = (response: JsonObject, communityId: number) => {
  const items = Array.isArray(response.items) ? response.items : [];
  return items.flatMap((item, index) => {
    if (!isObject(item)) return [];
    const id =
      safeInteger(item.id) ??
      safeInteger(item.conversation_message_id) ??
      index + 1;
    const fromId = safeInteger(item.from_id);
    const date = safeInteger(item.date) ?? 0;
    const attachments = Array.isArray(item.attachments) ? item.attachments : [];
    const text = textValue(item.text, 12_000);
    const outgoing =
      item.out === 1 || item.out === true || fromId === -communityId;

    return [
      {
        id,
        fromId,
        date,
        text:
          text ||
          (attachments.length > 0 ? "Вложение" : "Сообщение без текста"),
        isOutgoing: outgoing,
        hasAttachment: attachments.length > 0,
      },
    ];
  });
};

export const createVkInboxRouter = ({
  vk,
  storage,
  fetcher = fetch,
}: VkApiOptions): Router => {
  const router = Router();
  const client = createVkApiClient(vk, fetcher);

  router.get("/status", (_request, response) => {
    response.json({
      configured: Boolean(vk.communityAccessToken && vk.communityId),
      communityId: vk.communityId ?? null,
      publishingConfigured: Boolean(vk.userAccessToken && vk.communityId),
      photoPublishingConfigured: Boolean(
        vk.userAccessToken &&
        vk.communityId &&
        storage?.apiUrl &&
        storage.projectToken,
      ),
    });
  });

  router.get("/conversations", async (_request, response) => {
    const { communityId } = client.getCredentials();
    const result = await client.call("messages.getConversations", {
      count: "50",
      filter: "all",
      extended: "1",
      group_id: String(communityId),
    });
    response.json({ conversations: mapConversations(result) });
  });

  router.get(
    "/conversations/:peerId/messages",
    validateRequest({ params: peerParamsSchema }),
    async (_request, response) => {
      const { peerId } = response.locals.input.params as z.infer<
        typeof peerParamsSchema
      >;
      const { communityId } = client.getCredentials();
      const result = await client.call("messages.getHistory", {
        peer_id: String(peerId),
        count: "50",
        rev: "1",
        extended: "0",
        group_id: String(communityId),
      });
      response.json({ messages: mapMessages(result, communityId) });
    },
  );

  return router;
};
