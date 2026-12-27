import { createFileRoute } from "@tanstack/react-router"

import { PublicPrivacyPage } from "@/features/public-site/PublicPrivacyPage"

export const Route = createFileRoute("/privacy")({
  component: PublicPrivacyPage,
})
