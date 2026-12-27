import { fetchJson } from "@/lib/fetchJson"

export type PublicPortfolioItem = {
  id: string
  title: string
  badge: string
  description: string
  highlights: string[]
  imageUrl: string | null
}

export const getPublicPortfolio = async () =>
  fetchJson<{ items: PublicPortfolioItem[] }>("/api/public/portfolio")
