import { Badge } from "@/components/ui/badge"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  AnimatedMoney,
  AnimatedNumber,
} from "@/features/workspace/AnimatedNumber"
import {
  createProjectChangeRequest,
  deleteProjectChangeRequest,
  formatDateTime,
  rublesToOptionalKopecks,
  updateProjectChangeRequest,
  type ProjectChangeRequestInput,
  type WorkspaceProject,
  type WorkspaceProjectChangeRequest,
  type WorkspaceProjectChangeRequestStatus,
} from "@/features/workspace/workspace.api"
import {
  ProjectResourceSection,
  ResourceFormActions,
} from "@/features/workspace/ProjectResourceSection"

const statusLabels: Record<WorkspaceProjectChangeRequestStatus, string> = {
  NEW: "Нужно оценить",
  AGREED: "Согласовано",
  DECLINED: "Отклонено",
  COMPLETED: "Выполнено",
}
const statusValues: WorkspaceProjectChangeRequestStatus[] = [
  "NEW",
  "AGREED",
  "DECLINED",
  "COMPLETED",
]
type Draft = Omit<
  ProjectChangeRequestInput,
  "extraCostKopecks" | "extraDays"
> & {
  extraCostRubles: string
  extraDaysText: string
}
const newDraft = (): Draft => ({
  title: "",
  description: "",
  status: "NEW",
  extraCostRubles: "",
  extraDaysText: "0",
})
const draftFromRecord = (change: WorkspaceProjectChangeRequest): Draft => ({
  title: change.title,
  description: change.description,
  status: change.status,
  extraCostRubles:
    change.extraCostKopecks === null
      ? ""
      : (Number(change.extraCostKopecks) / 100).toFixed(2),
  extraDaysText: String(change.extraDays),
})
const toInput = (draft: Draft): ProjectChangeRequestInput => {
  const extraCostKopecks = rublesToOptionalKopecks(draft.extraCostRubles)
  if (extraCostKopecks === undefined) {
    throw new Error("Укажите стоимость числом или оставьте поле пустым.")
  }
  const extraDays = Number(draft.extraDaysText)
  if (!Number.isInteger(extraDays) || extraDays < 0 || extraDays > 3650) {
    throw new Error(
      "Дополнительный срок укажите целым числом от 0 до 3650 дней."
    )
  }
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    status: draft.status,
    extraCostKopecks,
    extraDays,
  }
}

export const ProjectChangeRequests = ({
  projectId,
  changeRequests,
}: {
  projectId: string
  changeRequests: WorkspaceProject["changeRequests"]
}) => {
  const openRequests = changeRequests.filter(
    (change) => change.status === "NEW" || change.status === "AGREED"
  ).length
  const prefix = `change-request-${projectId}`

  return (
    <ProjectResourceSection
      eyebrow="ИЗМЕНЕНИЕ ОБЪЁМА"
      title="Новые пожелания клиента"
      description="Запишите дополнительную работу, цену и сдвиг срока до того, как брать её в работу."
      summary={
        <>
          Требуют решения или выполнения:{" "}
          <AnimatedNumber value={openRequests} />
        </>
      }
      records={changeRequests}
      emptyMessage="Новых пожеланий пока нет. Фиксируйте здесь то, что выходит за первоначальную договорённость."
      addLabel="Добавить изменение"
      deleteTitle="Удалить запрос на изменение?"
      getRecordTitle={(change) => change.title}
      newDraft={newDraft}
      draftFromRecord={draftFromRecord}
      create={(draft) => createProjectChangeRequest(projectId, toInput(draft))}
      update={(changeId, draft) =>
        updateProjectChangeRequest(projectId, changeId, toInput(draft))
      }
      remove={(changeId) => deleteProjectChangeRequest(projectId, changeId)}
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
                Новое пожелание *
              </FieldLabel>
              <Input
                id={`${prefix}-title`}
                required
                maxLength={160}
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
                placeholder="Например: добавить каталог услуг"
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`${prefix}-description`}>
                Что меняется
              </FieldLabel>
              <Textarea
                id={`${prefix}-description`}
                maxLength={3000}
                rows={2}
                value={draft.description}
                onChange={(event) =>
                  setDraft({ ...draft, description: event.target.value })
                }
                placeholder="Объём работ и договорённость с клиентом"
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
                      .value as WorkspaceProjectChangeRequestStatus,
                  })
                }
              >
                {statusValues.map((value) => (
                  <option key={value} value={value}>
                    {statusLabels[value]}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-cost`}>Доплата, ₽</FieldLabel>
              <Input
                id={`${prefix}-cost`}
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={draft.extraCostRubles}
                onChange={(event) =>
                  setDraft({ ...draft, extraCostRubles: event.target.value })
                }
                placeholder="Оставьте пустым, если ещё не оценили"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-days`}>
                Добавит к сроку, дней
              </FieldLabel>
              <Input
                id={`${prefix}-days`}
                type="number"
                min="0"
                max="3650"
                step="1"
                value={draft.extraDaysText}
                onChange={(event) =>
                  setDraft({ ...draft, extraDaysText: event.target.value })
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
      renderRecord={(change) => (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{change.title}</h3>
            <Badge
              variant={
                change.status === "NEW"
                  ? "outline"
                  : change.status === "DECLINED"
                    ? "destructive"
                    : "secondary"
              }
            >
              {statusLabels[change.status]}
            </Badge>
          </div>
          {change.description && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {change.description}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Доплата:{" "}
            {change.extraCostKopecks === null ? (
              "не оценена"
            ) : (
              <AnimatedMoney amount={change.extraCostKopecks} />
            )}
            {" · Срок: "}
            <AnimatedNumber value={change.extraDays} prefix="+" suffix=" дн." />
            {` · ${formatDateTime(change.updatedAt)}`}
          </p>
        </div>
      )}
    />
  )
}
