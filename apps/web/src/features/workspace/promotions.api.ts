import { fetchJson } from "@/lib/fetchJson"

export type WorkspacePromotion = {
  id: string
  dateLabel: string
  title: string
  conditions: string
  active: boolean
}

export type WorkspacePromotionsResponse = {
  promotions: WorkspacePromotion[]
  updatedAt: string | null
}

export const getWorkspacePromotions = () =>
  fetchJson<WorkspacePromotionsResponse>("/api/workspace/promotions")

export const saveWorkspacePromotions = (promotions: WorkspacePromotion[]) =>
  fetchJson<WorkspacePromotionsResponse>("/api/workspace/promotions", {
    method: "PUT",
    body: { promotions },
  })
