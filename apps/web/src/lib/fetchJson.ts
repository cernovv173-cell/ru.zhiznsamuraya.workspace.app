type JsonRequest = Omit<RequestInit, "body"> & { body?: unknown }

export class HttpError extends Error {
  readonly status: number

  constructor(response: Response, message?: string) {
    super(message || `HTTP ${response.status} ${response.statusText}`.trim())
    this.name = "HttpError"
    this.status = response.status
  }
}

export const fetchJson = async <T = unknown>(
  url: string | URL,
  { body, ...init }: JsonRequest = {}
): Promise<T | null> => {
  const headers = new Headers(init.headers)
  if (!headers.has("Accept")) headers.set("Accept", "application/json")
  if (body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }

  const response = await fetch(url, {
    ...init,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (!response.ok) {
    const error: unknown = await response.json().catch(() => null)
    const payload = error && typeof error === "object" ? error : null
    const nestedError =
      payload && "error" in payload && payload.error && typeof payload.error === "object"
        ? payload.error
        : null
    const message =
      payload && "message" in payload && typeof payload.message === "string"
        ? payload.message
        : nestedError && "message" in nestedError && typeof nestedError.message === "string"
          ? nestedError.message
          : undefined
    throw new HttpError(response, message)
  }

  const text = await response.text()
  return text.trim() ? (JSON.parse(text) as T) : null
}
