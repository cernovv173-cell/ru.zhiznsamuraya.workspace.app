import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  createClient,
  fromDateTimeLocalValue,
  getTeamUsers,
  toDateTimeLocalValue,
  updateClient,
  type ClientInput,
  type WorkspaceClient,
} from "@/features/workspace/workspace.api"

const clientStatuses = [
  { value: "LEAD", label: "Новый" },
  { value: "ACTIVE", label: "В работе" },
  { value: "PAUSED", label: "Пауза" },
  { value: "ARCHIVED", label: "Архив" },
] as const

const contactPreferences = [
  { value: "PHONE", label: "Телефон" },
  { value: "EMAIL", label: "Электронная почта" },
  { value: "TELEGRAM", label: "Telegram" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "OTHER", label: "Другое" },
] as const

type ClientForm = Omit<ClientInput, "nextContactAt" | "assignedTo"> & {
  nextContactAt: string
  assignedTo: string
}

const emptyClient: ClientForm = {
  name: "",
  phone: "",
  company: "",
  email: "",
  website: "",
  address: "",
  source: "",
  contactPreference: "PHONE",
  status: "LEAD",
  notes: "",
  assignedTo: "",
  nextContactAction: "",
  nextContactAt: "",
}

export const ClientEditor = ({
  client,
  onDone,
}: {
  client?: WorkspaceClient
  onDone: () => void
}) => {
  const queryClient = useQueryClient()
  const teamQuery = useQuery({
    queryKey: ["workspace-team-users"],
    queryFn: getTeamUsers,
  })
  const activeTeamUsers = teamQuery.data?.users.filter((user) => user.active) ?? []
  const [form, setForm] = useState<ClientForm>(() =>
    client
      ? {
          name: client.name,
          phone: client.phone,
          company: client.company,
          email: client.email,
          website: client.website,
          address: client.address,
          source: client.source,
          contactPreference: client.contactPreference,
          status: client.status,
          notes: client.notes,
          assignedTo: client.assignedTo ?? "",
          nextContactAction: client.nextContactAction,
          nextContactAt: toDateTimeLocalValue(client.nextContactAt),
        }
      : emptyClient
  )
  const mutation = useMutation({
    mutationFn: (input: ClientInput) =>
      client ? updateClient(client.id, input) : createClient(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      onDone()
      toast.success(client ? "Карточка клиента обновлена." : "Клиент добавлен.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить клиента."
      ),
  })

  const setField = <K extends keyof ClientForm>(
    field: K,
    value: ClientForm[K]
  ) => setForm((previous) => ({ ...previous, [field]: value }))

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (form.phone.replace(/\D/gu, "").length < 4) {
      toast.error("Укажите рабочий номер телефона.")
      return
    }
    const website = form.website.trim()
    mutation.mutate({
      ...form,
      name: form.name.trim(),
      phone: form.phone.trim(),
      website:
        website && !/^https?:\/\//iu.test(website)
          ? `https://${website}`
          : website,
      assignedTo: form.assignedTo || null,
      nextContactAction: form.nextContactAction.trim(),
      nextContactAt: fromDateTimeLocalValue(form.nextContactAt),
    })
  }

  return (
    <Card className="workspace-panel">
      <CardContent className="p-5 sm:p-6">
        <div className="mb-5">
          <p className="eyebrow">
            {client ? "КАРТОЧКА КЛИЕНТА" : "НОВАЯ КАРТОЧКА"}
          </p>
          <h2 className="mt-1 text-lg font-semibold">
            {client ? "Редактировать клиента" : "Добавить клиента"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Контакты, источник знакомства и важные рабочие заметки — без паролей
            и секретов.
          </p>
        </div>

        <form className="grid gap-4" onSubmit={submit}>
          <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="client-name">Имя / контакт *</FieldLabel>
              <Input
                id="client-name"
                autoComplete="name"
                required
                maxLength={120}
                value={form.name}
                onChange={(event) => setField("name", event.target.value)}
                placeholder="Например, Анна Иванова"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="client-company">Компания</FieldLabel>
              <Input
                id="client-company"
                autoComplete="organization"
                maxLength={160}
                value={form.company}
                onChange={(event) => setField("company", event.target.value)}
                placeholder="Название организации"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="client-phone">Телефон *</FieldLabel>
              <Input
                id="client-phone"
                type="tel"
                autoComplete="tel"
                required
                minLength={3}
                maxLength={32}
                value={form.phone}
                onChange={(event) => setField("phone", event.target.value)}
                placeholder="+7 900 000-00-00"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="client-email">Электронная почта</FieldLabel>
              <Input
                id="client-email"
                type="email"
                autoComplete="email"
                maxLength={254}
                value={form.email}
                onChange={(event) => setField("email", event.target.value)}
                placeholder="name@example.ru"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="client-website">Сайт</FieldLabel>
              <Input
                id="client-website"
                inputMode="url"
                maxLength={255}
                value={form.website}
                onChange={(event) => setField("website", event.target.value)}
                placeholder="example.ru"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="client-address">Город / адрес</FieldLabel>
              <Input
                id="client-address"
                autoComplete="street-address"
                maxLength={500}
                value={form.address}
                onChange={(event) => setField("address", event.target.value)}
                placeholder="Город или адрес для встреч"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="client-source">Источник</FieldLabel>
              <Input
                id="client-source"
                maxLength={120}
                value={form.source}
                onChange={(event) => setField("source", event.target.value)}
                placeholder="Рекомендация, сайт, соцсети…"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="client-contact-preference">
                Удобный канал связи
              </FieldLabel>
              <NativeSelect
                id="client-contact-preference"
                className="w-full"
                value={form.contactPreference}
                onChange={(event) =>
                  setField(
                    "contactPreference",
                    event.target.value as ClientInput["contactPreference"]
                  )
                }
              >
                {contactPreferences.map((preference) => (
                  <NativeSelectOption
                    key={preference.value}
                    value={preference.value}
                  >
                    {preference.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="client-status">Статус клиента</FieldLabel>
              <NativeSelect
                id="client-status"
                className="w-full"
                value={form.status}
                onChange={(event) =>
                  setField(
                    "status",
                    event.target.value as ClientInput["status"]
                  )
                }
              >
                {clientStatuses.map((status) => (
                  <NativeSelectOption key={status.value} value={status.value}>
                    {status.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="client-assigned-to">Ответственный</FieldLabel>
              <NativeSelect
                id="client-assigned-to"
                className="w-full"
                value={form.assignedTo}
                onChange={(event) => setField("assignedTo", event.target.value)}
              >
                <NativeSelectOption value="">Не назначен</NativeSelectOption>
                {activeTeamUsers.map((user) => (
                  <NativeSelectOption key={user.id} value={user.username}>
                    {user.username}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="client-next-contact-action">
                Следующий шаг по клиенту
              </FieldLabel>
              <Input
                id="client-next-contact-action"
                maxLength={500}
                value={form.nextContactAction}
                onChange={(event) =>
                  setField("nextContactAction", event.target.value)
                }
                placeholder="Например, отправить смету"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="client-next-contact-at">
                Когда связаться
              </FieldLabel>
              <Input
                id="client-next-contact-at"
                type="datetime-local"
                value={form.nextContactAt}
                onChange={(event) =>
                  setField("nextContactAt", event.target.value)
                }
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="client-notes">Заметки о клиенте</FieldLabel>
              <Textarea
                id="client-notes"
                maxLength={3000}
                rows={3}
                value={form.notes}
                onChange={(event) => setField("notes", event.target.value)}
                placeholder="Контекст общения, пожелания, что важно учесть…"
              />
            </Field>
          </FieldGroup>
          <div className="flex flex-wrap gap-2">
            <Button className="h-10 rounded-xl" disabled={mutation.isPending}>
              {mutation.isPending
                ? "Сохраняем…"
                : client
                  ? "Сохранить изменения"
                  : "Сохранить клиента"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-10 rounded-xl"
              onClick={onDone}
              disabled={mutation.isPending}
            >
              Отмена
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
