import { fetchJson } from "@/lib/fetchJson"

export type PublicOrderTrackingStatus = {
  status: "ACCEPTED" | "REVISION" | "COMPLETED"
  updatedAt: string
  expiresAt: string
}

const requireData = <T>(value: T | null): T => {
  if (value === null) throw new Error("Сервер вернул пустой ответ.")
  return value
}

export const getPublicOrderTrackingStatus = async (
  token: string,
  signal?: AbortSignal
) =>
  requireData(
    await fetchJson<PublicOrderTrackingStatus>(
      "/api/public/order-tracking/lookup",
      { method: "POST", body: { token }, signal }
    )
  )
