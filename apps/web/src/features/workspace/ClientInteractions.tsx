import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"
import { ChevronDown, History, Plus } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  createClientInteraction,
  formatDateTime,
  fromDateTimeLocalValue,
  getClientInteractions,
  toDateTimeLocalValue,
  type ClientInteractionChannel,
  type ClientInteractionType,
  type NewClientInteraction,
  type WorkspaceClient,
} from "@/features/workspace/workspace.api"

const interactionTypes: {
  value: ClientInteractionType
  label: string
}[] = [
  { value: "CALL", label: "Звонок" },
  { value: "MESSAGE", label: "Переписка" },
  { value: "MEETING", label: "Встреча" },
  { value: "OTHER", label: "Другое" },
]

const interactionChannels: {
  value: ClientInteractionChannel
  label: string
}[] = [
  { value: "PHONE", label: "Телефон" },
  { value: "EMAIL", label: "Электронная почта" },
  { value: "TELEGRAM", label: "Telegram" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "IN_PERSON", label: "Личная встреча" },
  { value: "OTHER", label: "Другое" },
]

const interactionTypeLabels = Object.fromEntries(
  interactionTypes.map(({ value, label }) => [value, label])
) as Record<ClientInteractionType, string>

const interactionChannelLabels = Object.fromEntries(
  interactionChannels.map(({ value, label }) => [value, label])
) as Record<ClientInteractionChannel, string>

type InteractionForm = Omit<NewClientInteraction, "occurredAt"> & {
  occurredAt: string
}

const createEmptyForm = (
  channel: ClientInteractionChannel
): InteractionForm => ({
  type: "MESSAGE",
  channel,
  summary: "",
  occurredAt: toDateTimeLocalValue(new Date().toISOString()),
})

export const ClientInteractions = ({ client }: { client: WorkspaceClient }) => {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<InteractionForm>(() =>
    createEmptyForm(client.contactPreference)
  )
  const history = useQuery({
    queryKey: ["client-interactions", client.id],
    queryFn: () => getClientInteractions(client.id),
    enabled: open,
  })
  const mutation = useMutation({
    mutationFn: (input: NewClientInteraction) =>
      createClientInteraction(client.id, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["client-interactions", client.id],
      })
      setForm((current) => ({
        ...current,
        summary: "",
        occurredAt: toDateTimeLocalValue(new Date().toISOString()),
      }))
      toast.success("Запись добавлена в историю клиента.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить запись."
      ),
  })

  const setField = <K extends keyof InteractionForm>(
    field: K,
    value: InteractionForm[K]
  ) => setForm((current) => ({ ...current, [field]: value }))

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const summary = form.summary.trim()
    const occurredAt = fromDateTimeLocalValue(form.occurredAt)
    if (!summary) {
      toast.error("Добавьте короткий итог разговора или сообщения.")
      return
    }
    if (!occurredAt) {
      toast.error("Укажите дату и время контакта.")
      return
    }
    mutation.mutate({ ...form, summary, occurredAt })
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="client-interactions">
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-9 rounded-lg px-2.5 text-sm"
          >
            <History data-icon="inline-start" size={15} />
            История общения
            <ChevronDown data-icon="inline-end" size={15} />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-3">
          <div className="grid gap-4 rounded-xl border border-border/70 bg-muted/25 p-4">
            <div>
              <p className="text-sm font-semibold">Новая запись</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Зафиксируйте, о чём договорились, чтобы важные детали не
                потерялись.
              </p>
            </div>
            <form className="grid gap-3" onSubmit={submit}>
              <FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor={`interaction-type-${client.id}`}>
                    Формат контакта
                  </FieldLabel>
                  <NativeSelect
                    id={`interaction-type-${client.id}`}
                    className="w-full"
                    value={form.type}
                    onChange={(event) =>
                      setField(
                        "type",
                        event.target.value as ClientInteractionType
                      )
                    }
                  >
                    {interactionTypes.map((item) => (
                      <NativeSelectOption key={item.value} value={item.value}>
                        {item.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                <Field>
                  <FieldLabel htmlFor={`interaction-channel-${client.id}`}>
                    Канал / место
                  </FieldLabel>
                  <NativeSelect
                    id={`interaction-channel-${client.id}`}
                    className="w-full"
                    value={form.channel}
                    onChange={(event) =>
                      setField(
                        "channel",
                        event.target.value as ClientInteractionChannel
                      )
                    }
                  >
                    {interactionChannels.map((item) => (
                      <NativeSelectOption key={item.value} value={item.value}>
                        {item.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                <Field className="sm:col-span-2">
                  <FieldLabel htmlFor={`interaction-date-${client.id}`}>
                    Дата и время контакта
                  </FieldLabel>
                  <Input
                    id={`interaction-date-${client.id}`}
                    type="datetime-local"
                    required
                    value={form.occurredAt}
                    onChange={(event) =>
                      setField("occurredAt", event.target.value)
                    }
                  />
                </Field>
                <Field className="sm:col-span-2">
                  <FieldLabel htmlFor={`interaction-summary-${client.id}`}>
                    Краткий итог *
                  </FieldLabel>
                  <Textarea
                    id={`interaction-summary-${client.id}`}
                    required
                    maxLength={2000}
                    rows={3}
                    value={form.summary}
                    onChange={(event) =>
                      setField("summary", event.target.value)
                    }
                    placeholder="Например: выбрали вариант дизайна, отправить смету до пятницы"
                  />
                </Field>
              </FieldGroup>
              <div>
                <Button
                  className="h-9 rounded-lg"
                  disabled={mutation.isPending}
                >
                  <Plus data-icon="inline-start" size={15} />
                  {mutation.isPending ? "Сохраняем…" : "Добавить запись"}
                </Button>
              </div>
            </form>

            <div className="border-t border-border/70 pt-4">
              <p className="mb-3 text-sm font-semibold">Предыдущие контакты</p>
              {history.isPending ? (
                <p className="text-sm text-muted-foreground" role="status">
                  Загружаем историю…
                </p>
              ) : history.isError ? (
                <div
                  className="flex flex-wrap items-center justify-between gap-3"
                  role="alert"
                >
                  <p className="text-sm text-muted-foreground">
                    Историю не удалось загрузить.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-lg"
                    onClick={() => void history.refetch()}
                  >
                    Повторить
                  </Button>
                </div>
              ) : history.data.interactions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Записей пока нет. Добавьте первую после звонка, переписки или
                  встречи.
                </p>
              ) : (
                <ol className="grid gap-2.5">
                  {history.data.interactions.map((interaction) => (
                    <li
                      key={interaction.id}
                      className="rounded-lg border border-border/70 bg-card/70 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">
                          {interactionTypeLabels[interaction.type]}
                        </Badge>
                        <Badge variant="outline">
                          {interactionChannelLabels[interaction.channel]}
                        </Badge>
                        <time
                          className="text-xs text-muted-foreground"
                          dateTime={interaction.occurredAt}
                        >
                          {formatDateTime(interaction.occurredAt)}
                        </time>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">
                        {interaction.summary}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}
