import { fetchJson } from "@/lib/fetchJson"

export type PublicReview = {
  id: string
  displayName: string
  reviewText: string
  publishedAt: string | null
}

type PublicReviewsResponse = { items: PublicReview[] }

type SubmitPublicReviewInput = {
  displayName: string
  reviewText: string
  publicationConsent: true
  website: string
}

const requireData = <T>(value: T | null): T => {
  if (value === null) throw new Error("Сервер вернул пустой ответ.")
  return value
}

export const getPublicReviews = async () =>
  requireData(
    await fetchJson<PublicReviewsResponse>("/api/public/reviews", {
      cache: "no-store",
    })
  )

export const submitPublicReview = async (input: SubmitPublicReviewInput) =>
  requireData(
    await fetchJson<{ submitted: true }>("/api/public/reviews", {
      method: "POST",
      body: input,
    })
  )
