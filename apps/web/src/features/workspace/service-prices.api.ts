import { fetchJson } from "@/lib/fetchJson"

export type WorkspaceServicePriceItem = {
  id: string
  title: string
  category: string
  description: string
  priceKopecks: string
  estimatedTime: string
  active: boolean
  position: number
  createdAt: string
  updatedAt: string
}

export type ServicePriceItemInput = Pick<
  WorkspaceServicePriceItem,
  | "title"
  | "category"
  | "description"
  | "priceKopecks"
  | "estimatedTime"
  | "active"
  | "position"
>

export const getServicePrices = async () =>
  fetchJson<{ items: WorkspaceServicePriceItem[] }>(
    "/api/workspace/service-prices"
  )

export const createServicePrice = (input: ServicePriceItemInput) =>
  fetchJson<{ item: WorkspaceServicePriceItem }>(
    "/api/workspace/service-prices",
    { method: "POST", body: input }
  )

export const updateServicePrice = (
  itemId: string,
  input: Partial<ServicePriceItemInput>
) =>
  fetchJson<{ item: WorkspaceServicePriceItem }>(
    `/api/workspace/service-prices/${itemId}`,
    { method: "PATCH", body: input }
  )
