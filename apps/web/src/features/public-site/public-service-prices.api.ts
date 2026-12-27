import { fetchJson } from "@/lib/fetchJson"

export type PublicServicePrice = {
  title: string
  category: string
  description: string
  priceKopecks: string
  promotionPriceKopecks: string | null
  promotionEndsOn: string | null
  estimatedTime: string
}

export const getPublicServicePrices = async () =>
  fetchJson<{ items: PublicServicePrice[] }>("/api/public/service-prices")
