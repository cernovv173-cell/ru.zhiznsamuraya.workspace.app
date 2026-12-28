import { fetchJson } from "@/lib/fetchJson"

export type WorkspacePortfolioItem = {
  id: string
  title: string
  badge: string
  description: string
  highlights: string[]
  imageUrl: string | null
  canAttachToVk: boolean
  active: boolean
  position: number
  createdAt: string
  updatedAt: string
}

export type PortfolioItemInput = Pick<
  WorkspacePortfolioItem,
  "title" | "badge" | "description" | "highlights" | "active" | "position"
>

const requireResponse = async <T>(request: Promise<T | null>): Promise<T> => {
  const result = await request
  if (!result) throw new Error("Сервер вернул пустой ответ.")
  return result
}

export const getPortfolioItems = () =>
  requireResponse(
    fetchJson<{ items: WorkspacePortfolioItem[] }>("/api/workspace/portfolio")
  )

export const createPortfolioItem = (input: PortfolioItemInput) =>
  requireResponse(
    fetchJson<{ item: WorkspacePortfolioItem }>("/api/workspace/portfolio", {
      method: "POST",
      body: input,
    })
  )

export const updatePortfolioItem = (
  itemId: string,
  input: Partial<PortfolioItemInput>
) =>
  requireResponse(
    fetchJson<{ item: WorkspacePortfolioItem }>(
      `/api/workspace/portfolio/${itemId}`,
      { method: "PATCH", body: input }
    )
  )

export const uploadPortfolioImage = async (itemId: string, file: File) => {
  if (file.size < 1 || file.size > 8 * 1024 * 1024) {
    throw new Error("Размер изображения должен быть не больше 8 МиБ.")
  }
  const extension = file.name.split(".").pop()?.toLowerCase() ?? ""
  const mimeByExtension: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
  }
  const contentType = mimeByExtension[extension]
  if (!contentType || file.type !== contentType) {
    throw new Error("Выберите изображение PNG, JPG или WebP.")
  }

  const response = await fetch(`/api/workspace/portfolio/${itemId}/image`, {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Portfolio-Image-Name": encodeURIComponent(file.name),
      "X-Portfolio-Image-Content-Type": encodeURIComponent(contentType),
      "X-Portfolio-Upload-Id": crypto.randomUUID(),
    },
    body: file,
  })
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null)
    const nestedError =
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      payload.error &&
      typeof payload.error === "object"
        ? payload.error
        : null
    const message =
      nestedError &&
      "message" in nestedError &&
      typeof nestedError.message === "string"
        ? nestedError.message
        : "Не удалось загрузить изображение."
    throw new Error(message)
  }
  return (await response.json()) as { item: WorkspacePortfolioItem }
}
