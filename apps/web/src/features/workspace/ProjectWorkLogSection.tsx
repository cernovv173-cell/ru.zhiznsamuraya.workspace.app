import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"
import { FileClock, Pencil, Plus, Trash2, X } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { AnimatedDuration } from "@/features/workspace/AnimatedNumber"
import { Textarea } from "@/components/ui/textarea"
import {
  createProjectWorkLog,
  deleteProjectWorkLog,
  formatDateTime,
  updateProjectWorkLog,
  type ProjectWorkLogInput,
  type WorkspaceProjectWorkLog,
} from "@/features/workspace/workspace.api"

type Draft = Omit<ProjectWorkLogInput, "durationMinutes"> & {
  durationHours: string
}
const emptyDraft = (): Draft => ({
  title: "",
  description: "",
  durationHours: "",
})
const toInput = (draft: Draft): ProjectWorkLogInput => ({
  title: draft.title.trim(),
  description: draft.description.trim(),
  durationMinutes: draft.durationHours.trim()
    ? Math.round(Number(draft.durationHours.replace(",", ".")) * 60)
    : 0,
})

export const ProjectWorkLogSection = ({
  projectId,
  workLogs,
}: {
  projectId: string
  workLogs: WorkspaceProjectWorkLog[]
}) => {
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [workLogToDelete, setWorkLogToDelete] =
    useState<WorkspaceProjectWorkLog | null>(null)

  const resetForm = () => {
    setAdding(false)
    setEditingId(null)
    setDraft(emptyDraft())
  }

  const saveMutation = useMutation({
    mutationFn: ({
      workLogId,
      input,
    }: {
      workLogId: string | null
      input: ProjectWorkLogInput
    }) =>
      workLogId
        ? updateProjectWorkLog(projectId, workLogId, input)
        : createProjectWorkLog(projectId, input),
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      resetForm()
      toast.success(
        variables.workLogId
          ? "Запись обновлена."
          : "Пояснение добавлено в историю проекта."
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить запись."
      ),
  })

  const deleteMutation = useMutation({
    mutationFn: (workLogId: string) =>
      deleteProjectWorkLog(projectId, workLogId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setWorkLogToDelete(null)
      toast.success("Запись удалена.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось удалить запись."
      ),
  })

  const startAdding = () => {
    setEditingId(null)
    setDraft(emptyDraft())
    setAdding(true)
  }

  const startEditing = (entry: WorkspaceProjectWorkLog) => {
    setAdding(false)
    setEditingId(entry.id)
    setDraft({
      title: entry.title,
      description: entry.description,
      durationHours: entry.durationMinutes
        ? String(entry.durationMinutes / 60)
        : "",
    })
  }

  const submit = (
    event: FormEvent<HTMLFormElement>,
    workLogId: string | null
  ) => {
    event.preventDefault()
    const durationHours = draft.durationHours.trim()
      ? Number(draft.durationHours.replace(",", "."))
      : 0
    if (
      !Number.isFinite(durationHours) ||
      durationHours < 0 ||
      durationHours > 168 ||
      !Number.isInteger(durationHours * 4)
    ) {
      toast.error("Укажите время от 0 до 168 часов с шагом 0,25 часа.")
      return
    }
    if (!draft.title.trim() || !draft.description.trim()) {
      toast.error("Заполните название и пояснение.")
      return
    }
    saveMutation.mutate({ workLogId, input: toInput(draft) })
  }

  const form = (workLogId: string | null) => {
    const prefix = `work-log-${projectId}-${workLogId ?? "new"}`
    return (
      <form
        className="grid gap-3 rounded-xl border border-border/70 bg-background/70 p-3"
        onSubmit={(event) => submit(event, workLogId)}
      >
        <FieldGroup className="grid gap-3">
          <Field>
            <FieldLabel htmlFor={`${prefix}-title`}>Что сделано *</FieldLabel>
            <Input
              id={`${prefix}-title`}
              required
              maxLength={160}
              value={draft.title}
              onChange={(event) =>
                setDraft({ ...draft, title: event.target.value })
              }
              placeholder="Например: собран первый экран сайта"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${prefix}-duration`}>
              Затраченное время, ч
            </FieldLabel>
            <Input
              id={`${prefix}-duration`}
              type="number"
              min="0"
              max="168"
              step="0.25"
              inputMode="decimal"
              value={draft.durationHours}
              onChange={(event) =>
                setDraft({ ...draft, durationHours: event.target.value })
              }
              placeholder="Например, 1,5"
            />
            <p className="text-xs text-muted-foreground">
              Можно оставить пустым. Принимаются четверти часа.
            </p>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${prefix}-description`}>
              Пояснение *
            </FieldLabel>
            <Textarea
              id={`${prefix}-description`}
              required
              maxLength={5000}
              rows={3}
              value={draft.description}
              onChange={(event) =>
                setDraft({ ...draft, description: event.target.value })
              }
              placeholder="Опишите результат, важные решения или что осталось сделать"
            />
          </Field>
        </FieldGroup>
        <div className="flex flex-wrap gap-2">
          <Button className="h-9 rounded-lg" disabled={saveMutation.isPending}>
            {saveMutation.isPending
              ? "Сохраняем…"
              : workLogId
                ? "Сохранить"
                : "Добавить в историю"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-9 rounded-lg"
            disabled={saveMutation.isPending}
            onClick={resetForm}
          >
            <X data-icon="inline-start" size={15} />
            Отмена
          </Button>
        </div>
      </form>
    )
  }

  return (
    <Card className="workspace-panel">
      <div className="workspace-panel-heading">
        <div>
          <p className="eyebrow">ИСТОРИЯ РАБОТ</p>
          <h2 className="mt-1 text-lg font-semibold">Что уже сделано</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Фиксируйте результаты и пояснения — будет проще вспомнить ход
            проекта.
          </p>
        </div>
        {!adding && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={startAdding}
            disabled={saveMutation.isPending}
          >
            <Plus data-icon="inline-start" size={15} />
            Добавить запись
          </Button>
        )}
      </div>
      <CardContent className="grid gap-3 p-4 pt-0 sm:p-5 sm:pt-0">
        {adding && form(null)}
        {workLogs.length === 0 && !adding && (
          <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center">
            <FileClock
              className="mx-auto text-muted-foreground"
              size={22}
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-medium">История пока пустая</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Добавьте первое пояснение о проделанной работе.
            </p>
          </div>
        )}
        <ol className="grid gap-3">
          {workLogs.map((entry) => (
            <li
              key={entry.id}
              className="rounded-xl border border-border/70 bg-muted/20 p-3 sm:p-4"
            >
              {editingId === entry.id ? (
                form(entry.id)
              ) : (
                <article>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold">{entry.title}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDateTime(entry.updatedAt)}
                        {entry.durationMinutes > 0 && (
                          <>
                            {" "}
                            ·{" "}
                            <AnimatedDuration minutes={entry.durationMinutes} />
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="rounded-lg"
                        aria-label={`Изменить запись «${entry.title}»`}
                        onClick={() => startEditing(entry)}
                        disabled={
                          saveMutation.isPending || deleteMutation.isPending
                        }
                      >
                        <Pencil size={15} />
                        <span className="sr-only sm:not-sr-only sm:ml-1">
                          Изменить
                        </span>
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="rounded-lg text-muted-foreground hover:text-destructive"
                        aria-label={`Удалить запись «${entry.title}»`}
                        onClick={() => setWorkLogToDelete(entry)}
                        disabled={
                          saveMutation.isPending || deleteMutation.isPending
                        }
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                    {entry.description}
                  </p>
                </article>
              )}
            </li>
          ))}
        </ol>
      </CardContent>
      <AlertDialog
        open={workLogToDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setWorkLogToDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить пояснение?</AlertDialogTitle>
            <AlertDialogDescription>
              Запись «{workLogToDelete?.title}» будет удалена из истории
              проекта.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Оставить
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={(event) => {
                event.preventDefault()
                if (workLogToDelete) deleteMutation.mutate(workLogToDelete.id)
              }}
            >
              {deleteMutation.isPending ? "Удаляем…" : "Удалить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
