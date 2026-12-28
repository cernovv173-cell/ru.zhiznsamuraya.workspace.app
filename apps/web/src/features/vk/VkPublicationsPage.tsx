import { Megaphone } from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"
import { VkPostComposer } from "@/features/vk/VkPostComposer"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"

export const VkPublicationsPage = () => (
  <WorkspaceLayout
    title="Публикации VK"
    description="Подготовьте запись с примерами работ, проверьте её и подтвердите публикацию или отложенную отправку."
  >
    <Card className="workspace-panel border-primary/15 bg-card/90">
      <CardContent className="flex items-start gap-3 p-4 sm:p-5">
        <span className="mt-0.5 rounded-lg bg-primary/10 p-2 text-primary">
          <Megaphone size={17} aria-hidden="true" />
        </span>
        <p className="text-sm leading-6 text-muted-foreground">
          Здесь можно готовить только публикации на стену сообщества. Просмотр
          входящих сообщений VK в рабочей зоне отключён.
        </p>
      </CardContent>
    </Card>
    <VkPostComposer />
  </WorkspaceLayout>
)
