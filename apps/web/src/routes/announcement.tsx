import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { CalendarClock, Eye, EyeOff, Timer } from "lucide-react"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  getHomepageAnnouncementSettings,
  saveHomepageAnnouncementSettings,
  type HomepageAnnouncementAfterDeadline,
  type HomepageAnnouncementInput,
  type HomepageAnnouncementSettingsResponse,
} from "@/features/homepage-announcement/homepage-announcement.api"
import { formatMoscowDateTimeInput } from "@/features/homepage-announcement/homepage-announcement.utils"
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"

const settingsQueryKey = ["workspace", "homepage-announcement"]

const AnnouncementEditor = ({
  initial,
  pending,
  onSave,
}: {
  initial: HomepageAnnouncementSettingsResponse
  pending: boolean
  onSave: (input: HomepageAnnouncementInput) => void
}) => {
  const [draft, setDraft] = useState({
    enabled: initial.announcement.enabled,
    text: initial.announcement.text,
    targetLocal: formatMoscowDateTimeInput(initial.announcement.targetAt),
    afterDeadline: initial.announcement.afterDeadline,
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSave({
      enabled: draft.enabled,
      text: draft.text.trim(),
      targetLocal: draft.targetLocal || null,
      afterDeadline: draft.afterDeadline,
    })
  }

  return (
    <Card className="workspace-panel">
      <CardContent className="grid gap-5 p-4 sm:p-6">
        <form className="grid gap-5" onSubmit={submit}>
          <label className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/65 p-4">
            <span className="flex min-w-0 items-start gap-3">
              {draft.enabled ? (
                <Eye
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
              ) : (
                <EyeOff
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
              <span>
                <span className="block text-sm font-semibold">
                  Показывать вывеску на главной
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  Пока выключена, текст и дата останутся в админке, а посетители
                  ничего не увидят.
                </span>
              </span>
            </span>
            <Switch
              id="announcement-enabled"
              checked={draft.enabled}
              onCheckedChange={(enabled) => setDraft({ ...draft, enabled })}
              aria-label="Показывать вывеску на главной"
            />
          </label>

          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="announcement-text">
                Текст объявления {draft.enabled ? "*" : ""}
              </FieldLabel>
              <Textarea
                id="announcement-text"
                required={draft.enabled}
                maxLength={800}
                rows={4}
                value={draft.text}
                onChange={(event) =>
                  setDraft({ ...draft, text: event.target.value })
                }
                placeholder="Например: До конца января действует специальная цена на создание лендинга."
              />
              <p className="text-xs text-muted-foreground">
                До 800 символов. Переносы строк сохранятся.
                <span className="ml-2 tabular-nums">
                  {draft.text.length}/800
                </span>
              </p>
            </Field>
            <Field>
              <FieldLabel htmlFor="announcement-target">
                Дата и время окончания {draft.enabled ? "*" : ""}
              </FieldLabel>
              <Input
                id="announcement-target"
                type="datetime-local"
                required={draft.enabled}
                value={draft.targetLocal}
                onChange={(event) =>
                  setDraft({ ...draft, targetLocal: event.target.value })
                }
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Время вводится по Москве (МСК, Europe/Moscow), независимо от
                часового пояса устройства.
              </p>
            </Field>
            <Field>
              <FieldLabel htmlFor="announcement-after-deadline">
                После окончания срока
              </FieldLabel>
              <NativeSelect
                id="announcement-after-deadline"
                value={draft.afterDeadline}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    afterDeadline: event.target
                      .value as HomepageAnnouncementAfterDeadline,
                  })
                }
                className="w-full"
              >
                <option value="show-complete">Показать «Срок завершён»</option>
                <option value="hide">Скрыть вывеску</option>
              </NativeSelect>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Настройка применяется автоматически в указанную дату и время.
              </p>
            </Field>
          </FieldGroup>

          <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-4">
            <Button className="rounded-lg" disabled={pending}>
              {pending ? "Сохраняем…" : "Сохранить вывеску"}
            </Button>
            <Badge variant={draft.enabled ? "default" : "secondary"}>
              {draft.enabled ? "Будет показана на сайте" : "Скрыта с сайта"}
            </Badge>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

const AnnouncementPage = () => {
  const queryClient = useQueryClient()
  const settingsQuery = useQuery({
    queryKey: settingsQueryKey,
    queryFn: getHomepageAnnouncementSettings,
  })
  const saveMutation = useMutation({
    mutationFn: saveHomepageAnnouncementSettings,
    onSuccess: async (data) => {
      if (data) queryClient.setQueryData(settingsQueryKey, data)
      await queryClient.invalidateQueries({
        queryKey: ["public-homepage-announcement"],
      })
      toast.success("Настройки вывески сохранены.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось сохранить вывеску. Попробуйте ещё раз."
      ),
  })

  return (
    <WorkspaceLayout
      title="Вывеска на главной"
      description="Настройте объявление и обратный отсчёт над прайсом услуг."
      action={<Timer className="size-5 text-primary" aria-hidden="true" />}
    >
      <div className="mx-auto grid w-full max-w-3xl gap-4">
        <Card className="workspace-panel">
          <CardContent className="flex items-start gap-3 p-4 sm:p-5">
            <CalendarClock
              className="mt-0.5 size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div className="grid gap-1">
              <h2 className="text-sm font-semibold">Где появится вывеска</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                На главной странице сайта, над блоком услуг и цен. Счётчик идёт
                до выбранного московского времени. Публикация страницы не
                требуется — изменения появятся сразу после сохранения.
              </p>
            </div>
          </CardContent>
        </Card>

        {settingsQuery.isPending ? (
          <LoadingState label="Загружаем настройки вывески…" />
        ) : settingsQuery.isError || !settingsQuery.data ? (
          <ErrorState
            onRetry={() => void settingsQuery.refetch()}
            label="Не удалось загрузить настройки вывески."
          />
        ) : (
          <AnnouncementEditor
            key={settingsQuery.data.updatedAt ?? "new-announcement"}
            initial={settingsQuery.data}
            pending={saveMutation.isPending}
            onSave={(input) => saveMutation.mutate(input)}
          />
        )}
      </div>
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/announcement")({
  component: AnnouncementPage,
})
