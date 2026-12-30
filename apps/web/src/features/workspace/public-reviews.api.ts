import { fetchJson } from "@/lib/fetchJson"

export type WorkspacePublicReview = {
  id: string
  displayName: string
  reviewText: string
  publicationConsent: boolean
  publicationConsentAt: string | null
  status: "PENDING" | "PUBLISHED" | "REJECTED"
  publishedAt: string | null
  createdAt: string
}

type ReviewsResponse = { items: WorkspacePublicReview[] }
const requireData = <T>(value: T | null): T => {
  if (value === null) throw new Error("Сервер вернул пустой ответ.")
  return value
}

export const getWorkspacePublicReviews = async () =>
  requireData(
    await fetchJson<ReviewsResponse>("/api/workspace/public-reviews", {
      cache: "no-store",
    })
  )

export const updateWorkspacePublicReview = async (
  reviewId: string,
  status: "PUBLISHED" | "REJECTED"
) =>
  requireData(
    await fetchJson<{ item: WorkspacePublicReview }>(
      `/api/workspace/public-reviews/${encodeURIComponent(reviewId)}`,
      { method: "PATCH", body: { status } }
    )
  )
