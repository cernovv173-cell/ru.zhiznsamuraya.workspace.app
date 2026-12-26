import { Badge } from "@/components/ui/badge"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber"
import { ProjectFileAttachments } from "@/features/workspace/ProjectFiles"
import {
  createProjectMaterial,
  deleteProjectMaterial,
  formatDate,
  formatDateTime,
  fromDateInputValue,
  updateProjectMaterial,
  type ProjectMaterialInput,
  type WorkspaceProject,
  type WorkspaceProjectMaterial,
  toDateInputValue,
} from "@/features/workspace/workspace.api"
import {
  ProjectResourceSection,
  ResourceFormActions,
} from "@/features/workspace/ProjectResourceSection"

type Draft = Omit<ProjectMaterialInput, "dueAt"> & { dueDate: string }
const newDraft = (): Draft => ({
  title: "",
  details: "",
  status: "WAITING",
  dueDate: "",
})
const draftFromRecord = (material: WorkspaceProjectMaterial): Draft => ({
  title: material.title,
  details: material.details,
  status: material.status,
  dueDate: toDateInputValue(material.dueAt),
})
const toInput = (draft: Draft): ProjectMaterialInput => ({
  title: draft.title.trim(),
  details: draft.details.trim(),
  status: draft.status,
  dueAt: fromDateInputValue(draft.dueDate),
})

export const ProjectMaterials = ({
  projectId,
  materials,
  files,
}: {
  projectId: string
  materials: WorkspaceProject["materials"]
  files: WorkspaceProject["files"]
}) => {
  const waiting = materials.filter((material) => material.status === "WAITING")
  const prefix = `material-${projectId}`

  return (
    <ProjectResourceSection
      eyebrow="МАТЕРИАЛЫ ОТ КЛИЕНТА"
      title="Что нужно получить"
      description="Список логотипов, текстов, фотографий и других вводных."
      summary={
        <>
          Ожидаем от клиента: <AnimatedNumber value={waiting.length} />
        </>
      }
      records={materials}
      emptyMessage="Пока ничего не ждём. Добавьте материалы, без которых проект не сдвинется."
      addLabel="Добавить материал"
      deleteTitle="Удалить запрос материала?"
      getRecordTitle={(material) => material.title}
      newDraft={newDraft}
      draftFromRecord={draftFromRecord}
      create={(draft) => createProjectMaterial(projectId, toInput(draft))}
      update={(materialId, draft) =>
        updateProjectMaterial(projectId, materialId, toInput(draft))
      }
      remove={(materialId) => deleteProjectMaterial(projectId, materialId)}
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
              <FieldLabel htmlFor={`${prefix}-title`}>
                Что получить *
              </FieldLabel>
              <Input
                id={`${prefix}-title`}
                required
                maxLength={160}
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
                placeholder="Например: логотип в хорошем качестве"
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`${prefix}-details`}>Подробности</FieldLabel>
              <Textarea
                id={`${prefix}-details`}
                maxLength={2000}
                rows={2}
                value={draft.details}
                onChange={(event) =>
                  setDraft({ ...draft, details: event.target.value })
                }
                placeholder="Формат, размер или куда отправить"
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
                    status: event.target
                      .value as ProjectMaterialInput["status"],
                  })
                }
              >
                <option value="WAITING">Ждём от клиента</option>
                <option value="RECEIVED">Получено</option>
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-due-date`}>
                Попросить до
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
          <p className="text-xs text-muted-foreground">
            Когда отметите «Получено», дата получения сохранится автоматически.
          </p>
          <ResourceFormActions
            isPending={isPending}
            isEditing={isEditing}
            onCancel={onCancel}
          />
        </form>
      )}
      renderRecord={(material) => (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{material.title}</h3>
            <Badge
              variant={material.status === "WAITING" ? "outline" : "secondary"}
            >
              {material.status === "WAITING" ? "Ждём" : "Получено"}
            </Badge>
          </div>
          {material.details && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {material.details}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {material.status === "WAITING"
              ? `Запрошено ${formatDateTime(material.requestedAt)} · срок ${formatDate(material.dueAt)}`
              : `Получено ${formatDateTime(material.receivedAt)}`}
          </p>
          <ProjectFileAttachments
            projectId={projectId}
            files={files}
            contextType="MATERIAL"
            contextId={material.id}
            contextTitle={material.title}
          />
        </div>
      )}
    />
  )
}
