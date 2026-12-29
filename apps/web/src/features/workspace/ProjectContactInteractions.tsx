import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import {
  Ban,
  CalendarClock,
  Check,
  Clock3,
  MessageSquareText,
  Phone,
  Plus,
  RotateCw,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  createProjectContactInteraction,
  formatDateTime,
  fromDateTimeLocalValue,
  getProjectContactInteractions,
  toDateTimeLocalValue,
  updateProjectContactInteraction,
  type ProjectContactInteractionAction,
  type ProjectContactInteractionUpdate,
  type WorkspaceProjectContact,
  type WorkspaceProjectContactInteraction,
} from "@/features/workspace/workspace.api"

const actionLabels: Record<ProjectContactInteractionAction, string> = {
  CALL: "Звонок",
  MESSAGE: "Сообщение",
}

type FollowUpDraft = {
  contactId: string
  action: ProjectContactInteractionAction
  scheduledAt: string
  topic: string
}

const emptyDraft = (contactId = ""): FollowUpDraft => ({
  contactId,
  action: "CALL",
  scheduledAt: toDateTimeLocalValue(
    new Date(Date.now() + 60 * 60_000).toISOString()
  ),
  topic: "",
})

const phoneHref = (phone: string, action: ProjectContactInteractionAction) => {
  const number = phone.replace(/[^\d+]/gu, "")
  return `${action === "CALL" ? "tel" : "sms"}:${number}`
}

const FollowUpCard = ({
  interaction,
  isPending,
  onComplete,
  onCancel,
}: {
  interaction: WorkspaceProjectContactInteraction
  isPending: boolean
  onComplete: (input: ProjectContactInteractionUpdate) => void
  onCancel: () => void
}) => {
  const [showCompletionForm, setShowCompletionForm] = useState(false)
  const [outcome, setOutcome] = useState("")
  const [agreement, setAgreement] = useState("")

  const submitCompletion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const result = outcome.trim()
    if (!result) {
      toast.error("Коротко запишите, как прошло общение.")
      return
    }
    onComplete({
      status: "COMPLETED",
      outcome: result,
      agreement: agreement.trim(),
    })
  }

  return (
    <li className="grid gap-3 rounded-xl border border-border/70 bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              {interaction.action === "CALL" ? (
                <Phone data-icon="inline-start" aria-hidden="true" />
              ) : (
                <MessageSquareText
                  data-icon="inline-start"
                  aria-hidden="true"
                />
              )}
              {actionLabels[interaction.action]}
            </Badge>
            <time
              className="inline-flex items-center gap-1 text-xs text-muted-foreground"
              dateTime={interaction.scheduledAt}
            >
              <Clock3 size={13} aria-hidden="true" />
              {formatDateTime(interaction.scheduledAt)}
            </time>
          </div>
          <p className="mt-2 text-sm font-semibold">
            {interaction.contactName}
          </p>
          <p className="text-xs text-muted-foreground">{interaction.phone}</p>
          <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">
            {interaction.topic}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          <Button asChild size="sm" variant="outline" className="rounded-lg">
            <a href={phoneHref(interaction.phone, interaction.action)}>
              {interaction.action === "CALL" ? (
                <Phone data-icon="inline-start" size={14} />
              ) : (
                <MessageSquareText data-icon="inline-start" size={14} />
              )}
              {interaction.action === "CALL" ? "Позвонить" : "Написать"}
            </a>
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-lg"
            variant={showCompletionForm ? "secondary" : "default"}
            disabled={isPending}
            onClick={() => setShowCompletionForm((current) => !current)}
          >
            <Check data-icon="inline-start" size={14} />
            Итог
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="rounded-lg text-muted-foreground hover:text-destructive"
            aria-label={`Отменить запланированный контакт с ${interaction.contactName}`}
            disabled={isPending}
            onClick={onCancel}
          >
            <Ban size={15} />
          </Button>
        </div>
      </div>

      {showCompletionForm && (
        <form
          className="grid gap-3 border-t border-border/70 pt-3"
          onSubmit={submitCompletion}
        >
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`follow-up-outcome-${interaction.id}`}>
                Как прошло общение? *
              </FieldLabel>
              <Textarea
                id={`follow-up-outcome-${interaction.id}`}
                required
                maxLength={2000}
                rows={2}
                value={outcome}
                onChange={(event) => setOutcome(event.target.value)}
                placeholder="Например: обсудили макет, клиенту подходит второй вариант"
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`follow-up-agreement-${interaction.id}`}>
                О чём договорились?
              </FieldLabel>
              <Textarea
                id={`follow-up-agreement-${interaction.id}`}
                maxLength={2000}
                rows={2}
                value={agreement}
                onChange={(event) => setAgreement(event.target.value)}
                placeholder="Например: отправить обновлённую смету до пятницы"
              />
            </Field>
          </FieldGroup>
          <div className="flex flex-wrap gap-2">
            <Button className="h-9 rounded-lg" disabled={isPending}>
              <Check data-icon="inline-start" size={15} />
              {isPending ? "Сохраняем…" : "Сохранить итог"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9 rounded-lg"
              disabled={isPending}
              onClick={() => setShowCompletionForm(false)}
            >
              <X data-icon="inline-start" size={15} />
              Отмена
            </Button>
          </div>
        </form>
      )}
    </li>
  )
}

export const ProjectContactInteractions = ({
  projectId,
  clientContact,
  contacts,
}: {
  projectId: string
  clientContact: { name: string; phone: string }
  contacts: WorkspaceProjectContact[]
}) => {
  const queryClient = useQueryClient()
  const queryKey = ["project-contact-interactions", projectId]
  const hasClientPhone = clientContact.phone.trim().length > 0
  const initialContactId = hasClientPhone
    ? ""
    : (contacts.find((contact) => contact.phone.trim().length > 0)?.id ?? "")
  const [draft, setDraft] = useState<FollowUpDraft>(() =>
    emptyDraft(initialContactId)
  )
  const [adding, setAdding] = useState(false)
  const [showHistory, setShowHistory] = useState(false)

  const interactionsQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getProjectContactInteractions(projectId, signal),
  })
  const createMutation = useMutation({
    mutationFn: () =>
      createProjectContactInteraction(projectId, {
        contactId: draft.contactId || null,
        action: draft.action,
        scheduledAt: fromDateTimeLocalValue(draft.scheduledAt) ?? "",
        topic: draft.topic.trim(),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
      setDraft(emptyDraft(initialContactId))
      setAdding(false)
      toast.success("Звонок или сообщение добавлены в план проекта.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось запланировать контакт."
      ),
  })
  const updateMutation = useMutation({
    mutationFn: ({
      interactionId,
      input,
    }: {
      interactionId: string
      input: ProjectContactInteractionUpdate
    }) => updateProjectContactInteraction(projectId, interactionId, input),
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey })
      if (variables.input.status === "COMPLETED") {
        toast.success("Итог общения сохранён в истории проекта.")
      } else {
        toast.success("Запланированный контакт отменён.")
      }
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось обновить запись."
      ),
  })

  const interactions = interactionsQuery.data?.interactions ?? []
  const planned = interactions
    .filter((interaction) => interaction.status === "PLANNED")
    .sort(
      (first, second) =>
        new Date(first.scheduledAt).getTime() -
        new Date(second.scheduledAt).getTime()
    )
  const history = interactions
    .filter((interaction) => interaction.status !== "PLANNED")
    .sort(
      (first, second) =>
        new Date(second.completedAt ?? second.scheduledAt).getTime() -
        new Date(first.completedAt ?? first.scheduledAt).getTime()
    )

  const submitNewFollowUp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!clientContact.phone.trim() && !draft.contactId) {
      toast.error("У выбранного клиента не указан номер телефона.")
      return
    }
    if (!draft.scheduledAt || !fromDateTimeLocalValue(draft.scheduledAt)) {
      toast.error("Укажите дату и время контакта.")
      return
    }
    if (!draft.topic.trim()) {
      toast.error("Напишите, о чём нужно поговорить.")
      return
    }
    createMutation.mutate()
  }

  const setDraftField = <K extends keyof FollowUpDraft>(
    field: K,
    value: FollowUpDraft[K]
  ) => setDraft((current) => ({ ...current, [field]: value }))

  const setInteractionStatus = (
    interactionId: string,
    input: ProjectContactInteractionUpdate
  ) => updateMutation.mutate({ interactionId, input })

  return (
    <section
      className="mt-4 grid gap-3 rounded-xl border border-border/70 bg-muted p-4"
      aria-labelledby={`project-contact-interactions-title-${projectId}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            id={`project-contact-interactions-title-${projectId}`}
            className="text-sm font-semibold"
          >
            План общения
          </h3>
          <Badge variant="outline">
            <CalendarClock data-icon="inline-start" aria-hidden="true" />
            {planned.length} запланировано
          </Badge>
        </div>
        <Button
          type="button"
          size="sm"
          variant={adding ? "secondary" : "outline"}
          className="rounded-lg"
          onClick={() => setAdding((current) => !current)}
          disabled={createMutation.isPending}
        >
          {adding ? (
            <X data-icon="inline-start" size={15} />
          ) : (
            <Plus data-icon="inline-start" size={15} />
          )}
          {adding ? "Закрыть форму" : "Запланировать"}
        </Button>
      </div>

      {adding && (
        <form
          className="grid gap-3 rounded-xl border border-border/70 bg-card p-3"
          onSubmit={submitNewFollowUp}
        >
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`follow-up-contact-${projectId}`}>
                Номер телефона
              </FieldLabel>
              <NativeSelect
                id={`follow-up-contact-${projectId}`}
                className="w-full"
                value={draft.contactId}
                onChange={(event) =>
                  setDraftField("contactId", event.target.value)
                }
              >
                {hasClientPhone && (
                  <NativeSelectOption value="">
                    {clientContact.name} · {clientContact.phone} (клиент)
                  </NativeSelectOption>
                )}
                {contacts
                  .filter((contact) => contact.phone.trim().length > 0)
                  .map((contact) => (
                    <NativeSelectOption key={contact.id} value={contact.id}>
                      {contact.name} · {contact.phone}
                    </NativeSelectOption>
                  ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor={`follow-up-action-${projectId}`}>
                Что сделать?
              </FieldLabel>
              <NativeSelect
                id={`follow-up-action-${projectId}`}
                className="w-full"
                value={draft.action}
                onChange={(event) =>
                  setDraftField(
                    "action",
                    event.target.value as ProjectContactInteractionAction
                  )
                }
              >
                <NativeSelectOption value="CALL">Позвонить</NativeSelectOption>
                <NativeSelectOption value="MESSAGE">
                  Написать
                </NativeSelectOption>
              </NativeSelect>
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`follow-up-date-${projectId}`}>
                Когда связаться?
              </FieldLabel>
              <Input
                id={`follow-up-date-${projectId}`}
                type="datetime-local"
                required
                value={draft.scheduledAt}
                onChange={(event) =>
                  setDraftField("scheduledAt", event.target.value)
                }
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`follow-up-topic-${projectId}`}>
                О чём поговорить? *
              </FieldLabel>
              <Textarea
                id={`follow-up-topic-${projectId}`}
                required
                maxLength={2000}
                rows={2}
                value={draft.topic}
                onChange={(event) => setDraftField("topic", event.target.value)}
                placeholder="Например: уточнить текст для главной и согласовать сроки"
              />
            </Field>
          </FieldGroup>
          {contacts.every((contact) => !contact.phone.trim()) &&
            !hasClientPhone && (
              <p className="text-sm text-destructive" role="alert">
                Для проекта пока не указан рабочий номер. Добавьте контакт или
                телефон клиента.
              </p>
            )}
          <div>
            <Button
              className="h-9 rounded-lg"
              disabled={
                createMutation.isPending ||
                (!hasClientPhone &&
                  contacts.every((contact) => !contact.phone.trim()))
              }
            >
              <CalendarClock data-icon="inline-start" size={15} />
              {createMutation.isPending ? "Сохраняем…" : "Добавить в план"}
            </Button>
          </div>
        </form>
      )}

      {interactionsQuery.isPending ? (
        <p className="text-sm text-muted-foreground" role="status">
          Загружаем план общения…
        </p>
      ) : interactionsQuery.isError ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3"
          role="alert"
        >
          <p className="text-sm text-muted-foreground">
            Не удалось загрузить звонки и сообщения по проекту.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={() => void interactionsQuery.refetch()}
          >
            <RotateCw data-icon="inline-start" size={14} />
            Повторить
          </Button>
        </div>
      ) : (
        <>
          {planned.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Запланированных звонков или сообщений пока нет.
            </p>
          ) : (
            <ol className="grid gap-2">
              {planned.map((interaction) => (
                <FollowUpCard
                  key={interaction.id}
                  interaction={interaction}
                  isPending={updateMutation.isPending}
                  onComplete={(input) =>
                    setInteractionStatus(interaction.id, input)
                  }
                  onCancel={() =>
                    setInteractionStatus(interaction.id, {
                      status: "CANCELLED",
                    })
                  }
                />
              ))}
            </ol>
          )}

          {history.length > 0 && (
            <div className="border-t border-border/70 pt-2">
              <Button
                type="button"
                variant="ghost"
                className="h-8 rounded-lg px-2 text-sm"
                aria-expanded={showHistory}
                onClick={() => setShowHistory((current) => !current)}
              >
                {showHistory
                  ? "Скрыть историю"
                  : `История общения · ${history.length}`}
              </Button>
              {showHistory && (
                <ol className="mt-2 grid gap-2">
                  {history.map((interaction) => (
                    <li
                      key={interaction.id}
                      className="grid gap-2 rounded-xl border border-border/70 bg-card p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            interaction.status === "COMPLETED"
                              ? "secondary"
                              : "outline"
                          }
                        >
                          {interaction.status === "COMPLETED"
                            ? "Завершено"
                            : "Отменено"}
                        </Badge>
                        <Badge variant="outline">
                          {actionLabels[interaction.action]}
                        </Badge>
                        <time
                          className="text-xs text-muted-foreground"
                          dateTime={
                            interaction.completedAt ?? interaction.scheduledAt
                          }
                        >
                          {formatDateTime(
                            interaction.completedAt ?? interaction.scheduledAt
                          )}
                        </time>
                        <span className="text-sm font-medium">
                          {interaction.contactName} · {interaction.phone}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed">
                        <span className="font-medium">Тема:</span>{" "}
                        {interaction.topic}
                      </p>
                      {interaction.outcome && (
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">
                          <span className="font-medium">Как прошло:</span>{" "}
                          {interaction.outcome}
                        </p>
                      )}
                      {interaction.agreement && (
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">
                          <span className="font-medium">Договорились:</span>{" "}
                          {interaction.agreement}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
