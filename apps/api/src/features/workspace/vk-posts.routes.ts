import { Router } from "express";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const VK_API_VERSION = "5.199";
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_POST_LENGTH = 10_000;
const MIN_SCHEDULE_DELAY_MS = 5 * 60_000;
const imageMimeTypes = ["image/png", "image/jpeg", "image/webp"] as const;
type ImageMimeType = (typeof imageMimeTypes)[number];

type PortfolioWork = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly imageStorageObjectId: string | null;
  readonly imageContentType: string | null;
  readonly imageSizeBytes: bigint | null;
};

type VkUploadServer = {
  readonly upload_url: string;
};

type VkUploadResult = {
  readonly server: number;
  readonly photo: string;
  readonly hash: string;
};

const postBodySchema = z
  .object({
    requestId: z.uuid(),
    message: z
      .string()
      .max(MAX_POST_LENGTH)
      .transform((value) => value.trim()),
    workIds: z
      .array(z.uuid())
      .max(5)
      .refine((ids) => new Set(ids).size === ids.length),
    publishAt: z.iso.datetime({ offset: true }).nullable(),
  })
  .strict()
  .refine(
    (input) => input.message.length > 0 || input.workIds.length > 0,
    "Добавьте текст или выберите работы.",
  );

type VkPostsRouterOptions = {
  readonly database?: DatabaseClient;
  readonly storage?: AppConfig["storage"];
  readonly vk: AppConfig["vk"];
  readonly fetcher?: typeof fetch;
};

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const safeInteger = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) ? value : null;

const postConfiguration = (vk: AppConfig["vk"]) => {
  if (!vk.userAccessToken || !vk.communityId) {
    throw new HttpError(
      503,
      "VK_PUBLISH_NOT_CONFIGURED",
      "Для публикаций нужен отдельный пользовательский ключ ВКонтакте с доступом к стене.",
    );
  }
  return { token: vk.userAccessToken, communityId: vk.communityId };
};

const callVkApi = async (
  fetcher: typeof fetch,
  token: string,
  method: string,
  parameters: Record<string, string>,
): Promise<unknown> => {
  const body = new URLSearchParams({
    ...parameters,
    access_token: token,
    v: VK_API_VERSION,
  });

  let response: Response;
  let payload: unknown;
  try {
    response = await fetcher(`https://api.vk.com/method/${method}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    payload = await response.json();
  } catch {
    throw new HttpError(
      502,
      "VK_UNAVAILABLE",
      "Не удалось получить ответ от ВКонтакте. Проверьте подключение и попробуйте ещё раз.",
    );
  }

  if (
    !response.ok ||
    !isObject(payload) ||
    !("response" in payload) ||
    "error" in payload
  ) {
    throw new HttpError(
      502,
      "VK_REQUEST_FAILED",
      "ВКонтакте не принял публикацию. Проверьте права ключа и попробуйте ещё раз.",
    );
  }

  return payload.response;
};

const hasStorage = (storage?: AppConfig["storage"]) =>
  Boolean(storage?.apiUrl && storage.projectToken);

const isPublishableImage = (
  work: PortfolioWork,
): work is PortfolioWork & {
  readonly imageStorageObjectId: string;
  readonly imageContentType: ImageMimeType;
  readonly imageSizeBytes: bigint;
} =>
  Boolean(
    work.imageStorageObjectId &&
    z.uuid().safeParse(work.imageStorageObjectId).success &&
    imageMimeTypes.includes(work.imageContentType as ImageMimeType) &&
    work.imageSizeBytes !== null &&
    work.imageSizeBytes > 0n &&
    work.imageSizeBytes <= BigInt(MAX_IMAGE_BYTES),
  );

const mimeExtension: Record<ImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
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

const readImageBytes = async (
  response: Response,
  expectedSize: bigint,
): Promise<Buffer> => {
  if (!response.body) {
    throw new HttpError(
      502,
      "VK_IMAGE_UNAVAILABLE",
      "Не удалось загрузить изображение выбранной работы.",
    );
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES || BigInt(total) > expectedSize) {
        await reader.cancel();
        throw new HttpError(
          502,
          "VK_IMAGE_INVALID",
          "Размер изображения выбранной работы не совпал с сохранённым файлом.",
        );
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(
      502,
      "VK_IMAGE_UNAVAILABLE",
      "Не удалось загрузить изображение выбранной работы.",
    );
  } finally {
    reader.releaseLock();
  }

  if (BigInt(total) !== expectedSize) {
    throw new HttpError(
      502,
      "VK_IMAGE_INVALID",
      "Размер изображения выбранной работы не совпал с сохранённым файлом.",
    );
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
};

const loadPortfolioImage = async (
  work: PortfolioWork & {
    readonly imageStorageObjectId: string;
    readonly imageContentType: ImageMimeType;
    readonly imageSizeBytes: bigint;
  },
  storage: AppConfig["storage"],
  fetcher: typeof fetch,
): Promise<Buffer> => {
  if (!storage.apiUrl || !storage.projectToken) {
    throw new HttpError(
      503,
      "FILE_STORAGE_NOT_CONFIGURED",
      "Хранилище изображений временно недоступно.",
    );
  }

  let response: Response;
  try {
    const baseUrl = `${storage.apiUrl.replace(/\/+$/u, "")}/objects`;
    response = await fetcher(
      `${baseUrl}/${encodeURIComponent(work.imageStorageObjectId)}`,
      {
        headers: { Authorization: `Bearer ${storage.projectToken}` },
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      },
    );
  } catch {
    throw new HttpError(
      502,
      "VK_IMAGE_UNAVAILABLE",
      "Не удалось загрузить изображение выбранной работы.",
    );
  }
  if (!response.ok) {
    throw new HttpError(
      502,
      "VK_IMAGE_UNAVAILABLE",
      "Не удалось загрузить изображение выбранной работы.",
    );
  }

  const bytes = await readImageBytes(response, work.imageSizeBytes);
  if (detectImageMime(bytes) !== work.imageContentType) {
    throw new HttpError(
      502,
      "VK_IMAGE_INVALID",
      "Сохранённое изображение выбранной работы не прошло проверку.",
    );
  }
  return bytes;
};

const validateUploadUrl = (value: unknown): URL => {
  if (typeof value !== "string") {
    throw new HttpError(
      502,
      "VK_UPLOAD_INVALID",
      "ВКонтакте не вернул адрес для загрузки фотографии.",
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(
      502,
      "VK_UPLOAD_INVALID",
      "ВКонтакте не вернул адрес для загрузки фотографии.",
    );
  }
  if (
    url.protocol !== "https:" ||
    (url.port !== "" && url.port !== "443") ||
    Boolean(url.username || url.password) ||
    !(url.hostname === "vk.com" || url.hostname.endsWith(".vk.com"))
  ) {
    throw new HttpError(
      502,
      "VK_UPLOAD_INVALID",
      "ВКонтакте вернул неожиданный адрес для загрузки фотографии.",
    );
  }
  return url;
};

const parseObjectResponse = (value: unknown): JsonObject => {
  if (!isObject(value)) {
    throw new HttpError(
      502,
      "VK_UPLOAD_INVALID",
      "ВКонтакте вернул неожиданный ответ при загрузке фотографии.",
    );
  }
  return value;
};

const uploadPortfolioPhoto = async (
  work: PortfolioWork & {
    readonly imageStorageObjectId: string;
    readonly imageContentType: ImageMimeType;
    readonly imageSizeBytes: bigint;
  },
  options: {
    readonly communityId: number;
    readonly storage: AppConfig["storage"];
    readonly token: string;
    readonly fetcher: typeof fetch;
  },
): Promise<string> => {
  const { communityId, storage, token, fetcher } = options;
  const uploadResponse = parseObjectResponse(
    await callVkApi(fetcher, token, "photos.getWallUploadServer", {
      group_id: String(communityId),
    }),
  );
  const uploadUrl = validateUploadUrl(uploadResponse.upload_url);
  const bytes = await loadPortfolioImage(work, storage, fetcher);
  const form = new FormData();
  form.append(
    "photo",
    new Blob([Uint8Array.from(bytes)], { type: work.imageContentType }),
    `work-${work.id}.${mimeExtension[work.imageContentType]}`,
  );

  let uploadedResponse: Response;
  let uploadedPayload: unknown;
  try {
    uploadedResponse = await fetcher(uploadUrl, {
      method: "POST",
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    uploadedPayload = await uploadedResponse.json();
  } catch {
    throw new HttpError(
      502,
      "VK_UPLOAD_FAILED",
      "Не удалось передать фотографию ВКонтакте. Публикация не отправлена.",
    );
  }
  const uploadResult = parseObjectResponse(uploadedPayload);
  const server = safeInteger(uploadResult.server);
  if (
    !uploadedResponse.ok ||
    server === null ||
    typeof uploadResult.photo !== "string" ||
    typeof uploadResult.hash !== "string"
  ) {
    throw new HttpError(
      502,
      "VK_UPLOAD_FAILED",
      "ВКонтакте не принял фотографию. Публикация не отправлена.",
    );
  }

  const saved = await callVkApi(fetcher, token, "photos.saveWallPhoto", {
    group_id: String(communityId),
    server: String(server),
    photo: uploadResult.photo,
    hash: uploadResult.hash,
  });
  if (!Array.isArray(saved) || !isObject(saved[0])) {
    throw new HttpError(
      502,
      "VK_UPLOAD_FAILED",
      "ВКонтакте не сохранил фотографию. Публикация не отправлена.",
    );
  }
  const photoId = safeInteger(saved[0].id);
  const ownerId = safeInteger(saved[0].owner_id);
  if (photoId === null || ownerId !== -communityId) {
    throw new HttpError(
      502,
      "VK_UPLOAD_FAILED",
      "ВКонтакте сохранил фотографию в неожиданном альбоме. Публикация не отправлена.",
    );
  }
  return `photo${ownerId}_${photoId}`;
};

const textForWork = (work: PortfolioWork) =>
  `Работа: ${work.title}\n${work.description.slice(0, 600)}`;

const composeFinalMessage = (
  message: string,
  textOnlyWorks: readonly PortfolioWork[],
) =>
  [message, ...textOnlyWorks.map(textForWork)]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MAX_POST_LENGTH);

export const createVkPostsRouter = ({
  database,
  storage = { apiUrl: undefined, projectToken: undefined },
  vk,
  fetcher = fetch,
}: VkPostsRouterOptions): Router => {
  const router = Router();

  router.get("/status", (_request, response) => {
    response.json({
      publishingConfigured: Boolean(vk.userAccessToken && vk.communityId),
      photoPublishingConfigured: Boolean(
        vk.userAccessToken &&
        vk.communityId &&
        storage?.apiUrl &&
        storage.projectToken,
      ),
    });
  });

  router.post(
    "/",
    validateRequest({ body: postBodySchema }),
    async (_request, response) => {
      const input = response.locals.input.body as z.infer<
        typeof postBodySchema
      >;
      const { communityId, token } = postConfiguration(vk);
      if (
        input.publishAt &&
        Date.parse(input.publishAt) < Date.now() + MIN_SCHEDULE_DELAY_MS
      ) {
        throw new HttpError(
          400,
          "VK_SCHEDULE_TOO_SOON",
          "Для отложенной публикации выберите время не менее чем через пять минут.",
        );
      }

      const client = getProjectOperationsDatabase(database);
      const works = input.workIds.length
        ? await client.workspacePortfolioItem.findMany({
            where: { id: { in: input.workIds }, active: true },
            select: {
              id: true,
              title: true,
              description: true,
              imageStorageObjectId: true,
              imageContentType: true,
              imageSizeBytes: true,
            },
          })
        : [];
      if (works.length !== input.workIds.length) {
        throw new HttpError(
          400,
          "VK_WORK_NOT_AVAILABLE",
          "Одна из выбранных работ больше недоступна. Обновите список и попробуйте ещё раз.",
        );
      }

      const canUploadPhotos = hasStorage(storage);
      const photoWorks = works.filter(
        (
          work,
        ): work is typeof work & {
          imageStorageObjectId: string;
          imageContentType: ImageMimeType;
          imageSizeBytes: bigint;
        } => canUploadPhotos && isPublishableImage(work),
      );
      const textOnlyWorks = works.filter(
        (work) => !photoWorks.some((photoWork) => photoWork.id === work.id),
      );
      const finalMessage = composeFinalMessage(input.message, textOnlyWorks);
      if (!finalMessage && photoWorks.length === 0) {
        throw new HttpError(
          400,
          "VK_POST_EMPTY",
          "Добавьте текст или выберите работы с описанием.",
        );
      }

      const attachments: string[] = [];
      for (const work of photoWorks) {
        attachments.push(
          await uploadPortfolioPhoto(work, {
            communityId,
            storage,
            token,
            fetcher,
          }),
        );
      }

      const parameters: Record<string, string> = {
        owner_id: String(-communityId),
        from_group: "1",
        friends_only: "0",
        signed: "0",
        guid: input.requestId,
      };
      if (finalMessage) parameters.message = finalMessage;
      if (attachments.length > 0)
        parameters.attachments = attachments.join(",");
      if (input.publishAt) {
        parameters.publish_date = String(
          Math.floor(Date.parse(input.publishAt) / 1000),
        );
      }

      const post = parseObjectResponse(
        await callVkApi(fetcher, token, "wall.post", parameters),
      );
      const postId = safeInteger(post.post_id);
      if (postId === null || postId <= 0) {
        throw new HttpError(
          502,
          "VK_POST_RESPONSE_INVALID",
          "ВКонтакте вернул неожиданный результат. Проверьте стену сообщества перед повтором.",
        );
      }
      const scheduledAt = input.publishAt
        ? new Date(input.publishAt).toISOString()
        : null;
      response.status(201).json({
        postId,
        scheduledAt,
        postUrl: `https://vk.ru/wall${-communityId}_${postId}`,
      });
    },
  );

  return router;
};
