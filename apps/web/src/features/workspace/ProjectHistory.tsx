import { useQuery } from "@tanstack/react-query"
import { History } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getProjectHistory } from "@/features/workspace/workspace.api"

export const ProjectHistory = ({ projectId }: { projectId: string }) => {
  const query = useQuery({
    queryKey: ["workspace", "project-history", projectId],
    queryFn: () => getProjectHistory(projectId),
  })

  return (
    <Card className="workspace-panel">
      <CardHeader className="border-b border-border/70 px-5 py-4">
        <p className="eyebrow">ПРОЗРАЧНОСТЬ РАБОТЫ</p>
        <CardTitle className="mt-1 flex items-center gap-2 text-lg">
          <History size={18} aria-hidden="true" /> История изменений
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {query.isPending ? (
          <p className="p-5 text-sm text-muted-foreground">Загружаем историю…</p>
        ) : query.isError ? (
          <p className="p-5 text-sm text-muted-foreground">История временно недоступна.</p>
        ) : query.data.events.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">Изменения проекта появятся здесь. Журнал не сохраняет пароли и содержимое внутренних заметок.</p>
        ) : (
          <ol className="divide-y divide-border/70">
            {query.data.events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3.5">
                <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm font-medium">{event.summary}</span>
                <span className="text-xs text-muted-foreground">{event.actorUsername} · {new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(event.createdAt))}</span>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
