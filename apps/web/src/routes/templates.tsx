import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { ClipboardList, Pencil, Plus, Trash2, X } from "lucide-react"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"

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
import { Textarea } from "@/components/ui/textarea"
import {
  createProjectTemplate,
  deleteProjectTemplate,
  getProjectTemplates,
  updateProjectTemplate,
  type ProjectTemplateInput,
  type WorkspaceProjectTemplate,
} from "@/features/workspace/workspace.api"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/features/workspace/WorkspaceUI"
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import { pluralizeRu } from "@/lib/russianPlural"

const emptyDraft = (): ProjectTemplateInput => ({
  title: "",
  description: "",
  taskTitles: [""],
  checkTitles: [""],
  stageTitles: ["Бриф и материалы", "Дизайн и согласование", "Разработка и запуск"],
})

const splitLines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

const TemplateForm = ({
  initial,
  pending,
  onCancel,
  onSave,
}: {
  initial: ProjectTemplateInput
  pending: boolean
  onCancel: () => void
  onSave: (input: ProjectTemplateInput) => void
}) => {
  const [draft, setDraft] = useState({
    ...initial,
    taskText: initial.taskTitles.join("\n"),
    checkText: initial.checkTitles.join("\n"),
    stageText: initial.stageTitles.join("\n"),
  })
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const taskTitles = splitLines(draft.taskText)
    const checkTitles = splitLines(draft.checkText)
    const stageTitles = splitLines(draft.stageText)
    if (!taskTitles.length || !checkTitles.length || !stageTitles.length) {
      toast.error("Добавьте хотя бы одну задачу, этап и пункт проверки.")
      return
    }
    onSave({
      title: draft.title.trim(),
      description: draft.description.trim(),
      taskTitles,
      checkTitles,
      stageTitles,
    })
  }

  return (
    <form
      className="grid gap-4 rounded-xl border border-border/70 bg-background/70 p-4"
      onSubmit={submit}
    >
      <FieldGroup className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="template-title">Название шаблона *</FieldLabel>
          <Input
            id="template-title"
            required
            maxLength={120}
            value={draft.title}
            onChange={(event) =>
              setDraft({ ...draft, title: event.target.value })
            }
            placeholder="Например, сайт услуг"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="template-description">
            Краткое описание
          </FieldLabel>
          <Input
            id="template-description"
            maxLength={500}
            value={draft.description}
            onChange={(event) =>
              setDraft({ ...draft, description: event.target.value })
            }
            placeholder="Для какого типа сайта этот набор"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="template-tasks">Стартовые задачи *</FieldLabel>
          <Textarea
            id="template-tasks"
            required
            rows={7}
            value={draft.taskText}
            onChange={(event) =>
              setDraft({ ...draft, taskText: event.target.value })
            }
            placeholder="Одна задача на строку"
          />
          <p className="text-xs text-muted-foreground">
            При создании проекта каждая строка станет задачей.
          </p>
        </Field>
        <Field>
          <FieldLabel htmlFor="template-stages">Этапы проекта *</FieldLabel>
          <Textarea
            id="template-stages"
            required
            rows={7}
            value={draft.stageText}
            onChange={(event) =>
              setDraft({ ...draft, stageText: event.target.value })
            }
            placeholder="Один этап на строку"
          />
          <p className="text-xs text-muted-foreground">
            Этапы появятся в новом проекте и будут отмечаться по мере работы.
          </p>
        </Field>
        <Field>
          <FieldLabel htmlFor="template-checks">
            Проверки перед сдачей *
          </FieldLabel>
          <Textarea
            id="template-checks"
            required
            rows={7}
            value={draft.checkText}
            onChange={(event) =>
              setDraft({ ...draft, checkText: event.target.value })
            }
            placeholder="Один пункт проверки на строку"
          />
          <p className="text-xs text-muted-foreground">
            Каждая строка попадёт в чек-лист нового проекта.
          </p>
        </Field>
      </FieldGroup>
      <div className="flex flex-wrap gap-2">
        <Button className="rounded-lg" disabled={pending}>
          {pending ? "Сохраняем…" : "Сохранить шаблон"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="rounded-lg"
          onClick={onCancel}
          disabled={pending}
        >
          <X data-icon="inline-start" size={15} /> Отмена
        </Button>
      </div>
    </form>
  )
}

const TemplateCard = ({
  template,
  onEdit,
  onDelete,
}: {
  template: WorkspaceProjectTemplate
  onEdit: () => void
  onDelete: () => void
}) => (
  <Card className="workspace-panel">
    <CardContent className="grid gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <ClipboardList size={18} aria-hidden="true" />
            </span>
            <h2 className="text-base font-semibold">{template.title}</h2>
          </div>
          {template.description && (
            <p className="mt-2 text-sm text-muted-foreground">
              {template.description}
            </p>
          )}
        </div>
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={onEdit}
          >
            <Pencil data-icon="inline-start" size={14} /> Изменить
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="rounded-lg text-muted-foreground hover:text-destructive"
            onClick={onDelete}
            aria-label={`Удалить шаблон «${template.title}»`}
          >
            <Trash2 size={15} />
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <AnimatedNumber value={template.taskTitles.length} />{" "}
            {pluralizeRu(template.taskTitles.length, [
              "задача",
              "задачи",
              "задач",
            ])}
          </p>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {template.taskTitles.slice(0, 4).map((title) => (
              <li key={title} className="text-muted-foreground">
                · {title}
              </li>
            ))}
            {template.taskTitles.length > 4 && (
              <li className="text-xs text-muted-foreground">
                и ещё <AnimatedNumber value={template.taskTitles.length - 4} />
              </li>
            )}
          </ul>
        </div>
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <AnimatedNumber value={template.stageTitles.length} />{" "}
            {pluralizeRu(template.stageTitles.length, ["этап", "этапа", "этапов"])}
          </p>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {template.stageTitles.slice(0, 4).map((title, index) => (
              <li key={`${index}-${title}`} className="text-muted-foreground">
                · {title}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <AnimatedNumber value={template.checkTitles.length} />{" "}
            {pluralizeRu(template.checkTitles.length, [
              "проверка",
              "проверки",
              "проверок",
            ])}
          </p>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {template.checkTitles.slice(0, 4).map((title) => (
              <li key={title} className="text-muted-foreground">
                · {title}
              </li>
            ))}
            {template.checkTitles.length > 4 && (
              <li className="text-xs text-muted-foreground">
                и ещё <AnimatedNumber value={template.checkTitles.length - 4} />
              </li>
            )}
          </ul>
        </div>
      </div>
    </CardContent>
  </Card>
)

const TemplatesPage = () => {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ["project-templates"],
    queryFn: getProjectTemplates,
  })
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<WorkspaceProjectTemplate | null>(null)
  const [deleting, setDeleting] = useState<WorkspaceProjectTemplate | null>(
    null
  )
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["project-templates"] })
  const saveMutation = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string | null
      input: ProjectTemplateInput
    }) =>
      id ? updateProjectTemplate(id, input) : createProjectTemplate(input),
    onSuccess: async () => {
      await refresh()
      setAdding(false)
      setEditing(null)
      toast.success("Шаблон сохранён.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить шаблон."
      ),
  })
  const deleteMutation = useMutation({
    mutationFn: deleteProjectTemplate,
    onSuccess: async () => {
      await refresh()
      setDeleting(null)
      toast.success("Шаблон удалён.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось удалить шаблон."
      ),
  })

  return (
    <WorkspaceLayout
      title="Шаблоны проектов"
      description="Соберите повторяемый стартовый набор задач и проверок для лендингов, сайтов компаний и магазинов."
      action={
        !adding && !editing ? (
          <Button className="rounded-xl" onClick={() => setAdding(true)}>
            <Plus data-icon="inline-start" size={16} />
            Новый шаблон
          </Button>
        ) : undefined
      }
    >
      {(adding || editing) && (
        <Card className="workspace-panel">
          <CardContent className="p-4 sm:p-5">
            <div className="mb-4">
              <p className="eyebrow">НАБОР ДЛЯ НОВОГО ПРОЕКТА</p>
              <h2 className="mt-1 text-lg font-semibold">
                {editing ? "Изменить шаблон" : "Создать шаблон"}
              </h2>
            </div>
            <TemplateForm
              key={editing?.id ?? "new-template"}
              initial={
                editing
                  ? {
                      title: editing.title,
                      description: editing.description,
                      taskTitles: editing.taskTitles,
                      checkTitles: editing.checkTitles,
                      stageTitles: editing.stageTitles,
                    }
                  : emptyDraft()
              }
              pending={saveMutation.isPending}
              onCancel={() => {
                setAdding(false)
                setEditing(null)
              }}
              onSave={(input) =>
                saveMutation.mutate({ id: editing?.id ?? null, input })
              }
            />
          </CardContent>
        </Card>
      )}
      {query.isPending ? <LoadingState label="Загружаем шаблоны…" /> : null}
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : null}
      {query.data?.templates.length === 0 && !adding && !editing && (
        <EmptyState
          title="Шаблонов пока нет"
          description="Создайте свой набор задач и проверок или повторите загрузку страницы."
        />
      )}
      {query.data?.templates.map((template) => (
        <TemplateCard
          key={template.id}
          template={template}
          onEdit={() => {
            setAdding(false)
            setEditing(template)
          }}
          onDelete={() => setDeleting(template)}
        />
      ))}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleting(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить шаблон?</AlertDialogTitle>
            <AlertDialogDescription>
              «{deleting?.title}» исчезнет из списка выбора для новых проектов.
              Уже созданные проекты и их задачи не изменятся.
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
                if (deleting) deleteMutation.mutate(deleting.id)
              }}
            >
              {deleteMutation.isPending ? "Удаляем…" : "Удалить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/templates")({ component: TemplatesPage })
