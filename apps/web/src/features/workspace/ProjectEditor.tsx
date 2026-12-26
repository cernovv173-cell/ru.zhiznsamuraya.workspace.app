import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"
import { CalendarDays, Pencil, Save, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  formatDate,
  fromDateInputValue,
  toDateInputValue,
  updateProject,
  type WorkspaceProject,
} from "@/features/workspace/workspace.api"

const statusLabels: Record<WorkspaceProject["status"], string> = {
  ACCEPTED: "В работе",
  REVISION: "На доработке",
  COMPLETED: "Завершён",
}

type ProjectDraft = {
  title: string
  status: WorkspaceProject["status"]
  deadline: string
  nextAction: string
  notes: string
}

const draftFromProject = (project: WorkspaceProject): ProjectDraft => ({
  title: project.title,
  status: project.status,
  deadline: toDateInputValue(project.deadlineAt),
  nextAction: project.nextAction,
  notes: project.notes,
})

export const ProjectEditor = ({ project }: { project: WorkspaceProject }) => {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(() => draftFromProject(project))
  const mutation = useMutation({
    mutationFn: () =>
      updateProject(project.id, {
        title: draft.title.trim(),
        status: draft.status,
        deadlineAt: fromDateInputValue(draft.deadline),
        nextAction: draft.nextAction.trim(),
        notes: draft.notes.trim(),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setEditing(false)
      toast.success("Карточка проекта обновлена.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось обновить проект."
      ),
  })

  const cancel = () => {
    setDraft(draftFromProject(project))
    setEditing(false)
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft.title.trim()) {
      toast.error("Укажите название проекта.")
      return
    }
    mutation.mutate()
  }

  return (
    <Card className="workspace-panel">
      <div className="workspace-panel-heading">
        <div>
          <p className="eyebrow">КАРТОЧКА ПРОЕКТА</p>
          <h2 className="mt-1 text-lg font-semibold">Основные сведения</h2>
        </div>
        {!editing && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={() => setEditing(true)}
          >
            <Pencil data-icon="inline-start" size={15} />
            Изменить проект
          </Button>
        )}
      </div>
      <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">
        {editing ? (
          <form className="grid gap-4" onSubmit={submit}>
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor={`project-title-${project.id}`}>
                  Название проекта *
                </FieldLabel>
                <Input
                  id={`project-title-${project.id}`}
                  required
                  maxLength={160}
                  value={draft.title}
                  onChange={(event) =>
                    setDraft({ ...draft, title: event.target.value })
                  }
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`project-status-${project.id}`}>
                  Статус
                </FieldLabel>
                <select
                  id={`project-status-${project.id}`}
                  className="form-select"
                  value={draft.status}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      status: event.target.value as WorkspaceProject["status"],
                    })
                  }
                >
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field>
                <FieldLabel htmlFor={`project-deadline-${project.id}`}>
                  Срок
                </FieldLabel>
                <Input
                  id={`project-deadline-${project.id}`}
                  type="date"
                  value={draft.deadline}
                  onChange={(event) =>
                    setDraft({ ...draft, deadline: event.target.value })
                  }
                />
              </Field>
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor={`project-next-action-${project.id}`}>
                  Следующий шаг
                </FieldLabel>
                <Input
                  id={`project-next-action-${project.id}`}
                  maxLength={500}
                  value={draft.nextAction}
                  onChange={(event) =>
                    setDraft({ ...draft, nextAction: event.target.value })
                  }
                  placeholder="Например, согласовать структуру"
                />
              </Field>
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor={`project-notes-${project.id}`}>
                  Заметки по проекту
                </FieldLabel>
                <Textarea
                  id={`project-notes-${project.id}`}
                  maxLength={5000}
                  rows={4}
                  value={draft.notes}
                  onChange={(event) =>
                    setDraft({ ...draft, notes: event.target.value })
                  }
                  placeholder="Важные договорённости и вводные"
                />
              </Field>
            </FieldGroup>
            <div className="flex flex-wrap gap-2">
              <Button className="rounded-xl" disabled={mutation.isPending}>
                <Save data-icon="inline-start" size={15} />
                {mutation.isPending ? "Сохраняем…" : "Сохранить изменения"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="rounded-xl"
                onClick={cancel}
                disabled={mutation.isPending}
              >
                <X data-icon="inline-start" size={15} />
                Отмена
              </Button>
            </div>
          </form>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Клиент
              </p>
              <p className="mt-1 font-medium">{project.clientName}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Статус
              </p>
              <p className="mt-1 font-medium">{statusLabels[project.status]}</p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <CalendarDays size={13} aria-hidden="true" />
                Срок
              </p>
              <p className="mt-1 font-medium">
                {formatDate(project.deadlineAt)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Следующий шаг
              </p>
              <p className="mt-1 font-medium">
                {project.nextAction || "Не указан"}
              </p>
            </div>
            {project.notes && (
              <div className="rounded-xl bg-muted/35 p-3 sm:col-span-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Заметки
                </p>
                <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">
                  {project.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
