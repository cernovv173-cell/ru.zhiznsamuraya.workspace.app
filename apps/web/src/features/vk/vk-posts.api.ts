import { fetchJson } from "@/lib/fetchJson"

export type VkPublishingStatus = {
  publishingConfigured: boolean
  photoPublishingConfigured: boolean
}

export type VkPostPayload = {
  requestId: string
  message: string
  workIds: string[]
  publishAt: string | null
}

export type VkPostResult = {
  postId: number
  scheduledAt: string | null
  postUrl: string
}

const requireResponse = async <T>(request: Promise<T | null>): Promise<T> => {
  const result = await request
  if (!result) throw new Error("Сервер вернул пустой ответ.")
  return result
}

export const getVkPublishingStatus = () =>
  requireResponse(
    fetchJson<VkPublishingStatus>("/api/workspace/vk/posts/status")
  )

export const publishVkPost = (payload: VkPostPayload) =>
  requireResponse(
    fetchJson<VkPostResult>("/api/workspace/vk/posts", {
      method: "POST",
      body: payload,
    })
  )
