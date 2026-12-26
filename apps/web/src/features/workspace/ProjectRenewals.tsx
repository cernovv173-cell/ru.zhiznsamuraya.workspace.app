import { Badge } from "@/components/ui/badge"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  AnimatedMoney,
  AnimatedNumber,
} from "@/features/workspace/AnimatedNumber"
import {
  createProjectRenewal,
  deleteProjectRenewal,
  formatDate,
  fromDateInputValue,
  rublesToOptionalKopecks,
  toDateInputValue,
  updateProjectRenewal,
  type ProjectRenewalInput,
  type WorkspaceProject,
  type WorkspaceProjectRenewal,
  type WorkspaceProjectRenewalType,
} from "@/features/workspace/workspace.api"
import {
  ProjectResourceSection,
  ResourceFormActions,
} from "@/features/workspace/ProjectResourceSection"

const typeLabels: Record<WorkspaceProjectRenewalType, string> = {
  DOMAIN: "Домен",
  HOSTING: "Хостинг",
  SSL: "SSL-сертификат",
  OTHER: "Другое",
}
const renewalTypes: WorkspaceProjectRenewalType[] = [
  "DOMAIN",
  "HOSTING",
  "SSL",
  "OTHER",
]

type Draft = Omit<ProjectRenewalInput, "renewalAt" | "amountKopecks"> & {
  renewalDate: string
  amountRubles: string
}

const newDraft = (): Draft => ({
  type: "DOMAIN",
  title: "",
  provider: "",
  renewalDate: "",
  amountRubles: "",
  notes: "",
})

const draftFromRecord = (renewal: WorkspaceProjectRenewal): Draft => ({
  type: renewal.type,
  title: renewal.title,
  provider: renewal.provider,
  renewalDate: toDateInputValue(renewal.renewalAt),
  amountRubles:
    renewal.amountKopecks === null
      ? ""
      : (Number(renewal.amountKopecks) / 100).toFixed(2),
  notes: renewal.notes,
})

const toInput = (draft: Draft): ProjectRenewalInput => {
  const renewalAt = fromDateInputValue(draft.renewalDate)
  if (!renewalAt) throw new Error("Укажите корректную дату продления.")
  const amountKopecks = rublesToOptionalKopecks(draft.amountRubles)
  if (amountKopecks === undefined) {
    throw new Error("Стоимость укажите числом или оставьте поле пустым.")
  }
  return {
    type: draft.type,
    title: draft.title.trim(),
    provider: draft.provider.trim(),
    renewalAt,
    amountKopecks,
    notes: draft.notes.trim(),
  }
}

const daysFromToday = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return Number.POSITIVE_INFINITY
  const today = new Date()
  const dateKey = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  const todayKey = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  )
  return Math.round((dateKey - todayKey) / 86_400_000)
}

export const ProjectRenewals = ({
  projectId,
  renewals,
}: {
  projectId: string
  renewals: WorkspaceProject["renewals"]
}) => {
  const overdue = renewals.filter(
    (renewal) => daysFromToday(renewal.renewalAt) < 0
  )
  const upcoming = renewals.filter((renewal) => {
    const days = daysFromToday(renewal.renewalAt)
    return days >= 0 && days <= 30
  })
  const prefix = `renewal-${projectId}`

  return (
    <ProjectResourceSection
      eyebrow="ДОМЕН И ОБСЛУЖИВАНИЕ"
      title="Продления и даты оплаты"
      description="Сохраните даты продления домена, хостинга и SSL — они появятся в напоминаниях на главной."
      summary={
        <>
          <AnimatedNumber value={upcoming.length} /> в ближайшие 30 дней ·{" "}
          <AnimatedNumber value={overdue.length} /> просрочено
        </>
      }
      records={renewals}
      emptyMessage="Дат продления пока нет. Добавьте домен, хостинг или сертификат, чтобы не пропустить оплату."
      addLabel="Добавить дату"
      deleteTitle="Удалить дату продления?"
      getRecordTitle={(renewal) => renewal.title}
      newDraft={newDraft}
      draftFromRecord={draftFromRecord}
      create={(draft) => createProjectRenewal(projectId, toInput(draft))}
      update={(renewalId, draft) =>
        updateProjectRenewal(projectId, renewalId, toInput(draft))
      }
      remove={(renewalId) => deleteProjectRenewal(projectId, renewalId)}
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
            <Field>
              <FieldLabel htmlFor={`${prefix}-type`}>Тип</FieldLabel>
              <select
                id={`${prefix}-type`}
                className="form-select"
                value={draft.type}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    type: event.target.value as WorkspaceProjectRenewalType,
                  })
                }
              >
                {renewalTypes.map((type) => (
                  <option key={type} value={type}>
                    {typeLabels[type]}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-title`}>Название *</FieldLabel>
              <Input
                id={`${prefix}-title`}
                required
                maxLength={160}
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
                placeholder="Например: домен example.ru"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-provider`}>Провайдер</FieldLabel>
              <Input
                id={`${prefix}-provider`}
                maxLength={160}
                value={draft.provider}
                onChange={(event) =>
                  setDraft({ ...draft, provider: event.target.value })
                }
                placeholder="REG.RU, хостинг-провайдер…"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-date`}>Продлить до *</FieldLabel>
              <Input
                id={`${prefix}-date`}
                type="date"
                required
                value={draft.renewalDate}
                onChange={(event) =>
                  setDraft({ ...draft, renewalDate: event.target.value })
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-amount`}>Стоимость, ₽</FieldLabel>
              <Input
                id={`${prefix}-amount`}
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={draft.amountRubles}
                onChange={(event) =>
                  setDraft({ ...draft, amountRubles: event.target.value })
                }
                placeholder="Можно оставить пустым"
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`${prefix}-notes`}>Комментарий</FieldLabel>
              <Textarea
                id={`${prefix}-notes`}
                maxLength={2000}
                rows={2}
                value={draft.notes}
                onChange={(event) =>
                  setDraft({ ...draft, notes: event.target.value })
                }
                placeholder="Например, где оплачивать или что проверить"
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
      renderRecord={(renewal) => {
        const days = daysFromToday(renewal.renewalAt)
        const badge: {
          label: string
          variant: "destructive" | "secondary" | "outline"
          days?: number
        } | null =
          days < 0
            ? { label: "Просрочено", variant: "destructive" as const }
            : days === 0
              ? { label: "Сегодня", variant: "secondary" as const }
              : days <= 30
                ? { label: "", days, variant: "outline" as const }
                : null
        return (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{renewal.title}</h3>
              <Badge variant="secondary">{typeLabels[renewal.type]}</Badge>
              {badge && (
                <Badge variant={badge.variant}>
                  {badge.days !== undefined ? (
                    <>
                      Через <AnimatedNumber value={badge.days} /> дн.
                    </>
                  ) : (
                    badge.label
                  )}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Продлить до {formatDate(renewal.renewalAt)}
              {renewal.provider ? ` · ${renewal.provider}` : ""}
              {renewal.amountKopecks !== null ? (
                <>
                  {" "}
                  · <AnimatedMoney amount={renewal.amountKopecks} />
                </>
              ) : (
                ""
              )}
            </p>
            {renewal.notes && (
              <p className="text-sm leading-relaxed text-muted-foreground">
                {renewal.notes}
              </p>
            )}
          </div>
        )
      }}
    />
  )
}
