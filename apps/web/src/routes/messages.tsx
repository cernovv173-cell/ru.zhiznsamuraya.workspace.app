import { createFileRoute } from "@tanstack/react-router"

import { VkInboxPage } from "@/features/vk/VkInboxPage"

export const Route = createFileRoute("/messages")({
  component: VkInboxPage,
})
