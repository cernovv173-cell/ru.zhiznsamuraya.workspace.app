import { createFileRoute } from "@tanstack/react-router"

import { AndroidUpdatesPage } from "@/features/android-updates/AndroidUpdatesPage"

export const Route = createFileRoute("/android-updates")({
  component: AndroidUpdatesPage,
})
