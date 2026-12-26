import { createFileRoute } from "@tanstack/react-router"

import { MobileAppPage } from "@/features/mobile-app/MobileAppPage"

export const Route = createFileRoute("/app")({
  component: MobileAppPage,
})
