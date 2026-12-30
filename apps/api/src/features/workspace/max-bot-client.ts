import type { AppConfig } from "../../lib/config.js";
import { HttpError } from "../../lib/http/http-error.js";

const MAX_API_ORIGIN = "https://platform-api2.max.ru";

type MaxMethod = "GET" | "POST";

type MaxRequestOptions = {
  readonly config: AppConfig["max"];
  readonly method: MaxMethod;
  readonly path: string;
  readonly body?: Readonly<Record<string, unknown>>;
  readonly fetcher?: typeof fetch;
};

export const requestMaxApi = async ({
  config,
  method,
  path,
  body,
  fetcher = fetch,
}: MaxRequestOptions): Promise<Response> => {
  if (!config.botToken || !config.proxyUrl || !config.proxyKey) {
    throw new HttpError(
      503,
      "MAX_NOT_CONFIGURED",
      "Для MAX ещё не настроено защищённое подключение.",
    );
  }

  let response: Response;
  try {
    response = await fetcher(
      new URL("/v1/outbound-proxy", config.proxyUrl),
      {
        method: "POST",
        redirect: "manual",
        headers: {
          authorization: `Bearer ${config.proxyKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          url: new URL(path, MAX_API_ORIGIN).toString(),
          method,
          headers: {
            authorization: config.botToken,
            ...(body ? { "content-type": "application/json" } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        signal: AbortSignal.timeout(12_000),
      },
    );
  } catch {
    throw new HttpError(
      502,
      "MAX_UNAVAILABLE",
      "MAX временно недоступен. Попробуйте позже.",
    );
  }

  if (response.status === 429) {
    throw new HttpError(
      503,
      "MAX_RATE_LIMITED",
      "MAX временно ограничил запросы. Повторите позже.",
    );
  }
  if (!response.ok) {
    throw new HttpError(
      502,
      "MAX_REQUEST_FAILED",
      "MAX не принял запрос. Проверьте подключение бота.",
    );
  }
  return response;
};

export const readMaxJson = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    throw new HttpError(
      502,
      "MAX_INVALID_RESPONSE",
      "MAX вернул ответ в неожиданном формате.",
    );
  }
};
