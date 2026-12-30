import { createFileRoute } from "@tanstack/react-router"

import { PublicReviewsPage } from "@/features/workspace/PublicReviewsPage"

export const Route = createFileRoute("/reviews")({
  component: PublicReviewsPage,
})
