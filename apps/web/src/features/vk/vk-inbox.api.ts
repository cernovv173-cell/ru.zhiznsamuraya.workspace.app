import { fetchJson } from "@/lib/fetchJson"

export type VkInboxStatus = {
  configured: boolean
  communityId: number | null
}

export type VkConversation = {
  peerId: number
  peerType: string
  displayName: string
  unreadCount: number
  lastMessage: {
    text: string
    date: number
    hasAttachment: boolean
  }
}

export type VkConversationMessage = {
  id: number
  fromId: number | null
  date: number
  text: string
  isOutgoing: boolean
  hasAttachment: boolean
}

const requireResponse = async <T>(request: Promise<T | null>): Promise<T> => {
  const result = await request
  if (!result) throw new Error("Сервер вернул пустой ответ.")
  return result
}

export const getVkInboxStatus = () =>
  requireResponse(fetchJson<VkInboxStatus>("/api/workspace/vk/status"))

export const getVkConversations = () =>
  requireResponse(
    fetchJson<{ conversations: VkConversation[] }>(
      "/api/workspace/vk/conversations"
    )
  )

export const getVkConversationMessages = (peerId: number) =>
  requireResponse(
    fetchJson<{ messages: VkConversationMessage[] }>(
      `/api/workspace/vk/conversations/${encodeURIComponent(peerId)}/messages`
    )
  )
