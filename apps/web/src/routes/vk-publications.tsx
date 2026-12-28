import { createFileRoute } from "@tanstack/react-router"

import { VkPublicationsPage } from "@/features/vk/VkPublicationsPage"

export const Route = createFileRoute("/vk-publications")({
  component: VkPublicationsPage,
})
