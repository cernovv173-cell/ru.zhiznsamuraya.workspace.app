import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, Circle, Clock3, ListChecks } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  updateProjectStage,
  type WorkspaceProjectStage,
} from "@/features/workspace/workspace.api"

const nextStatus: Record<WorkspaceProjectStage["status"], WorkspaceProjectStage["status"]> = {
  TODO: "IN_PROGRESS",
  IN_PROGRESS: "DONE",
  DONE: "TODO",
}

const statusLabel: Record<WorkspaceProjectStage["status"], string> = {
  TODO: "Не начат",
  IN_PROGRESS: "В работе",
  DONE: "Готово",
}

export const ProjectStages = ({
  projectId,
  stages,
}: {
  projectId: string
  stages: WorkspaceProjectStage[]
}) => {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({ stageId, status }: { stageId: string; status: WorkspaceProjectStage["status"] }) =>
      updateProjectStage(projectId, stageId, status),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Не удалось обновить этап."),
  })
  const completed = stages.filter((stage) => stage.status === "DONE").length
  const percent = stages.length ? Math.round((completed / stages.length) * 100) : 0

  return (
    <Card className="workspace-panel">
      <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
        <div>
          <p className="eyebrow">ХОД ПРОЕКТА</p>
          <CardTitle className="mt-1 flex items-center gap-2 text-lg">
            <ListChecks size={18} aria-hidden="true" /> Этапы и прогресс
          </CardTitle>
        </div>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
          {completed}/{stages.length}
        </span>
      </CardHeader>
      <CardContent className="grid gap-4 p-4 sm:p-5">
        <div
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Прогресс этапов"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        {stages.length === 0 ? (
          <p className="text-sm text-muted-foreground">В шаблоне пока не заданы этапы.</p>
        ) : (
          <ol className="grid gap-2 sm:grid-cols-2">
            {stages.map((stage, index) => {
              const Icon = stage.status === "DONE" ? CheckCircle2 : stage.status === "IN_PROGRESS" ? Clock3 : Circle
              return (
                <li key={stage.id} className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted-foreground">Этап {index + 1}</span>
                    <span className="block truncate text-sm font-medium">{stage.title}</span>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 rounded-lg"
                    disabled={mutation.isPending}
                    aria-label={`${stage.title}: ${statusLabel[stage.status]}. Нажмите, чтобы переключить статус.`}
                    onClick={() => mutation.mutate({ stageId: stage.id, status: nextStatus[stage.status] })}
                  >
                    {statusLabel[stage.status]}
                  </Button>
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
