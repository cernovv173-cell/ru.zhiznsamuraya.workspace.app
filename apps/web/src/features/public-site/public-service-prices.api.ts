import { fetchJson } from "@/lib/fetchJson"

export type PublicServicePrice = {
  title: string
  category: string
  description: string
  priceKopecks: string
  estimatedTime: string
}

export const getPublicServicePrices = async () =>
  fetchJson<{ items: PublicServicePrice[] }>("/api/public/service-prices")
