import { Badge } from "@/components/ui/badge"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber"
import { ProjectFileAttachments } from "@/features/workspace/ProjectFiles"
import {
  createProjectTask,
  deleteProjectTask,
  formatDate,
  fromDateInputValue,
  updateProjectTask,
  type ProjectTaskInput,
  type WorkspaceProject,
  type WorkspaceProjectTask,
  type WorkspaceProjectTaskPriority,
  type WorkspaceProjectTaskStatus,
  toDateInputValue,
} from "@/features/workspace/workspace.api"
import {
  ProjectResourceSection,
  ResourceFormActions,
} from "@/features/workspace/ProjectResourceSection"
import { pluralizeRu } from "@/lib/russianPlural"

const statusLabels: Record<WorkspaceProjectTaskStatus, string> = {
  TODO: "К выполнению",
  IN_PROGRESS: "В работе",
  WAITING_CLIENT: "Ждём клиента",
  DONE: "Готово",
}
const priorityLabels: Record<WorkspaceProjectTaskPriority, string> = {
  LOW: "Низкая",
  NORMAL: "Обычная",
  HIGH: "Высокая",
}
const draftStatusValues: WorkspaceProjectTaskStatus[] = [
  "TODO",
  "IN_PROGRESS",
  "WAITING_CLIENT",
  "DONE",
]
const priorityValues: WorkspaceProjectTaskPriority[] = ["NORMAL", "HIGH", "LOW"]

type Draft = Omit<ProjectTaskInput, "dueAt"> & { dueDate: string }
const newDraft = (): Draft => ({
  title: "",
  description: "",
  status: "TODO",
  priority: "NORMAL",
  dueDate: "",
})
const draftFromRecord = (task: WorkspaceProjectTask): Draft => ({
  title: task.title,
  description: task.description,
  status: task.status,
  priority: task.priority,
  dueDate: toDateInputValue(task.dueAt),
})

const toInput = (draft: Draft): ProjectTaskInput => ({
  title: draft.title.trim(),
  description: draft.description.trim(),
  status: draft.status,
  priority: draft.priority,
  dueAt: fromDateInputValue(draft.dueDate),
})

export const ProjectTasks = ({
  projectId,
  tasks,
  files,
}: {
  projectId: string
  tasks: WorkspaceProject["tasks"]
  files: WorkspaceProject["files"]
}) => {
  const prefix = `task-${projectId}`
  const active = tasks.filter((task) => task.status !== "DONE")

  return (
    <ProjectResourceSection
      eyebrow="ПЛАН РАБОТ"
      title="Задачи проекта"
      description="Разбейте следующий шаг на конкретные дела и сроки."
      summary={
        <>
          <AnimatedNumber value={active.length} />{" "}
          {pluralizeRu(active.length, [
            "активная задача",
            "активные задачи",
            "активных задач",
          ])}
        </>
      }
      records={tasks}
      emptyMessage="Задач пока нет. Добавьте первое дело, чтобы ничего не потерялось."
      addLabel="Добавить задачу"
      deleteTitle="Удалить задачу?"
      getRecordTitle={(task) => task.title}
      newDraft={newDraft}
      draftFromRecord={draftFromRecord}
      create={(draft) => createProjectTask(projectId, toInput(draft))}
      update={(taskId, draft) =>
        updateProjectTask(projectId, taskId, toInput(draft))
      }
      remove={(taskId) => deleteProjectTask(projectId, taskId)}
      renderForm={({
        draft,
        setDraft,
        isPending,
        isEditing,
        onCancel,
        onSubmit,
      }) => (
        <form className="grid gap-3" onSubmit={onSubmit}>
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`${prefix}-title`}>Задача *</FieldLabel>
              <Input
                id={`${prefix}-title`}
                required
                maxLength={160}
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
                placeholder="Например: подготовить тексты для главной"
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`${prefix}-description`}>
                Подробности
              </FieldLabel>
              <Textarea
                id={`${prefix}-description`}
                maxLength={2000}
                rows={2}
                value={draft.description}
                onChange={(event) =>
                  setDraft({ ...draft, description: event.target.value })
                }
                placeholder="Что именно нужно сделать"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-status`}>Статус</FieldLabel>
              <select
                id={`${prefix}-status`}
                className="form-select"
                value={draft.status}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    status: event.target.value as WorkspaceProjectTaskStatus,
                  })
                }
              >
                {draftStatusValues.map((value) => (
                  <option key={value} value={value}>
                    {statusLabels[value]}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-priority`}>Важность</FieldLabel>
              <select
                id={`${prefix}-priority`}
                className="form-select"
                value={draft.priority}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    priority: event.target
                      .value as WorkspaceProjectTaskPriority,
                  })
                }
              >
                {priorityValues.map((value) => (
                  <option key={value} value={value}>
                    {priorityLabels[value]}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-due-date`}>
                Срок выполнения
              </FieldLabel>
              <Input
                id={`${prefix}-due-date`}
                type="date"
                value={draft.dueDate}
                onChange={(event) =>
                  setDraft({ ...draft, dueDate: event.target.value })
                }
              />
            </Field>
          </FieldGroup>
          <ResourceFormActions
            isPending={isPending}
            isEditing={isEditing}
            onCancel={onCancel}
          />
        </form>
      )}
      renderRecord={(task) => (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{task.title}</h3>
            <Badge variant={task.status === "DONE" ? "secondary" : "outline"}>
              {statusLabels[task.status]}
            </Badge>
            {task.priority === "HIGH" && (
              <Badge variant="destructive">Важная</Badge>
            )}
          </div>
          {task.description && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {task.description}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Срок: {formatDate(task.dueAt)}
          </p>
          <ProjectFileAttachments
            projectId={projectId}
            files={files}
            contextType="TASK"
            contextId={task.id}
            contextTitle={task.title}
          />
        </div>
      )}
    />
  )
}
