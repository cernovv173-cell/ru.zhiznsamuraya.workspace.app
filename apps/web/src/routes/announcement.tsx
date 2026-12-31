import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import {
  CalendarClock,
  Eye,
  EyeOff,
  Plus,
  Snowflake,
  Timer,
  Trash2,
} from "lucide-react"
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
  getHomepageHolidayPresentationSettings,
  saveHomepageAnnouncementSettings,
  saveHomepageHolidayPresentationSettings,
  type HomepageAnnouncementAfterDeadline,
  type HomepageAnnouncementInput,
  type HomepageAnnouncementSettingsResponse,
  type HomepageHolidayFaqItem,
  type HomepageHolidayPresentationInput,
  type HomepageHolidayPresentationResponse,
} from "@/features/homepage-announcement/homepage-announcement.api"
import { formatMoscowDateTimeInput } from "@/features/homepage-announcement/homepage-announcement.utils"
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"

const settingsQueryKey = ["workspace", "homepage-announcement"]
const holidaySettingsQueryKey = ["workspace", "homepage-holiday-presentation"]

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

const HolidayPresentationEditor = ({
  initial,
  pending,
  onSave,
}: {
  initial: HomepageHolidayPresentationResponse
  pending: boolean
  onSave: (input: HomepageHolidayPresentationInput) => void
}) => {
  const [draft, setDraft] = useState({
    enabled: initial.holiday.enabled,
    portalEnabled: initial.holiday.portalEnabled,
    bannerText: initial.holiday.bannerText,
    workScheduleText: initial.holiday.workScheduleText,
    faqItems: initial.holiday.faqItems,
    startsLocal: formatMoscowDateTimeInput(initial.holiday.startsAt),
    endsLocal: formatMoscowDateTimeInput(initial.holiday.endsAt),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSave({
      enabled: draft.enabled,
      portalEnabled: draft.portalEnabled,
      bannerText: draft.bannerText.trim(),
      workScheduleText: draft.workScheduleText.trim(),
      faqItems: draft.faqItems.map((item) => ({
        ...item,
        question: item.question.trim(),
        answer: item.answer.trim(),
      })),
      startsLocal: draft.startsLocal || null,
      endsLocal: draft.endsLocal || null,
    })
  }

  const updateFaqItem = (
    id: string,
    changes: Partial<HomepageHolidayFaqItem>
  ) => {
    setDraft((current) => ({
      ...current,
      faqItems: current.faqItems.map((item) =>
        item.id === id ? { ...item, ...changes } : item
      ),
    }))
  }

  const addFaqItem = () => {
    if (draft.faqItems.length >= 12) return
    setDraft((current) => ({
      ...current,
      faqItems: [
        ...current.faqItems,
        { id: crypto.randomUUID(), question: "", answer: "" },
      ],
    }))
  }

  const removeFaqItem = (id: string) => {
    setDraft((current) => ({
      ...current,
      faqItems: current.faqItems.filter((item) => item.id !== id),
    }))
  }

  return (
    <Card className="workspace-panel">
      <CardContent className="grid gap-5 p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <Snowflake
            className="mt-0.5 size-5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="grid gap-1">
            <h2 className="text-sm font-semibold">
              Новогодняя плашка и график
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Лёгкое оформление и текст показываются только в заданный период. В
              момент окончания срока плашка, график и праздничный акцент
              отключаются автоматически.
            </p>
          </div>
        </div>

        <form className="grid gap-5" onSubmit={submit}>
          <label className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/65 p-4">
            <span className="min-w-0">
              <span className="block text-sm font-semibold">
                Показывать праздничное оформление
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                Декор, плашка и заполненный график включатся и выключатся по
                указанным датам.
              </span>
            </span>
            <Switch
              id="holiday-presentation-enabled"
              checked={draft.enabled}
              onCheckedChange={(enabled) => setDraft({ ...draft, enabled })}
              aria-label="Показывать праздничное оформление"
            />
          </label>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-primary/15 bg-primary/5 p-4">
            <span className="min-w-0">
              <span className="block text-sm font-semibold">
                Праздничный блок в клиентском кабинете
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                Отдельный переключатель для поздравления, сводки проекта и FAQ.
                Отключение здесь не затрагивает оформление публичного сайта.
              </span>
            </span>
            <Switch
              id="holiday-portal-enabled"
              checked={draft.portalEnabled}
              onCheckedChange={(portalEnabled) =>
                setDraft({ ...draft, portalEnabled })
              }
              aria-label="Показывать праздничный блок в клиентском кабинете"
            />
          </label>

          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="holiday-presentation-start">
                Начать показ {draft.enabled ? "*" : ""}
              </FieldLabel>
              <Input
                id="holiday-presentation-start"
                type="datetime-local"
                required={draft.enabled}
                value={draft.startsLocal}
                onChange={(event) =>
                  setDraft({ ...draft, startsLocal: event.target.value })
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="holiday-presentation-end">
                Автоматически отключить {draft.enabled ? "*" : ""}
              </FieldLabel>
              <Input
                id="holiday-presentation-end"
                type="datetime-local"
                required={draft.enabled}
                value={draft.endsLocal}
                onChange={(event) =>
                  setDraft({ ...draft, endsLocal: event.target.value })
                }
              />
            </Field>
            <p className="-mt-2 text-xs leading-relaxed text-muted-foreground sm:col-span-2">
              Время вводится по Москве (МСК), независимо от часового пояса
              устройства. В момент даты отключения оформление уже будет скрыто.
            </p>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="holiday-presentation-banner">
                Текст плашки {draft.enabled ? "*" : ""}
              </FieldLabel>
              <Textarea
                id="holiday-presentation-banner"
                required={draft.enabled}
                maxLength={240}
                rows={2}
                value={draft.bannerText}
                onChange={(event) =>
                  setDraft({ ...draft, bannerText: event.target.value })
                }
                placeholder="Например: С Новым годом!"
              />
              <p className="text-xs text-muted-foreground">
                До 240 символов. Этот текст показывается и как поздравление в
                клиентском кабинете, когда включён его праздничный блок.
              </p>
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="holiday-presentation-schedule">
                График работы в праздники
              </FieldLabel>
              <Textarea
                id="holiday-presentation-schedule"
                maxLength={1000}
                rows={4}
                value={draft.workScheduleText}
                onChange={(event) =>
                  setDraft({ ...draft, workScheduleText: event.target.value })
                }
                placeholder="Укажите фактические часы или даты выходных — пустое поле на сайте не отображается."
              />
              <p className="text-xs text-muted-foreground">
                До 1000 символов. Цены и сроки проектирования этим расписанием
                не меняются.
              </p>
            </Field>
          </FieldGroup>

          <section
            className="grid gap-3 rounded-xl border border-border/70 bg-background/65 p-4 sm:p-5"
            aria-labelledby="holiday-portal-faq-heading"
          >
            <div className="grid gap-1">
              <h3
                id="holiday-portal-faq-heading"
                className="text-sm font-semibold"
              >
                Праздничный FAQ для клиентов
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Вопросы и ответы показываются только в клиентском кабинете по
                персональной ссылке и в праздничный период. Не добавляйте
                непроверенные сроки или условия.
              </p>
            </div>
            {draft.faqItems.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
                FAQ пока пуст. Добавьте только вопросы с подтверждёнными
                ответами; пустой список не будет показан клиентам.
              </p>
            ) : (
              <div className="grid gap-3">
                {draft.faqItems.map((item, index) => (
                  <div
                    key={item.id}
                    className="grid gap-3 rounded-lg border border-border/70 bg-card p-3 sm:p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        Вопрос {index + 1}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="rounded-lg text-muted-foreground"
                        onClick={() => removeFaqItem(item.id)}
                        aria-label={`Удалить вопрос ${index + 1}`}
                      >
                        <Trash2 data-icon="inline-start" size={14} />
                        Удалить
                      </Button>
                    </div>
                    <FieldGroup className="grid gap-3">
                      <Field>
                        <FieldLabel htmlFor={`holiday-faq-question-${item.id}`}>
                          Вопрос
                        </FieldLabel>
                        <Input
                          id={`holiday-faq-question-${item.id}`}
                          required
                          maxLength={180}
                          value={item.question}
                          onChange={(event) =>
                            updateFaqItem(item.id, {
                              question: event.target.value,
                            })
                          }
                          placeholder="Напишите вопрос клиента"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor={`holiday-faq-answer-${item.id}`}>
                          Ответ
                        </FieldLabel>
                        <Textarea
                          id={`holiday-faq-answer-${item.id}`}
                          required
                          maxLength={1500}
                          rows={3}
                          value={item.answer}
                          onChange={(event) =>
                            updateFaqItem(item.id, {
                              answer: event.target.value,
                            })
                          }
                          placeholder="Введите подтверждённый ответ"
                        />
                      </Field>
                    </FieldGroup>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                До 12 вопросов; изменения сохраняются вместе с праздничными
                настройками.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-lg"
                onClick={addFaqItem}
                disabled={draft.faqItems.length >= 12}
              >
                <Plus data-icon="inline-start" size={14} />
                Добавить вопрос
              </Button>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-4">
            <Button className="rounded-lg" disabled={pending}>
              {pending ? "Сохраняем…" : "Сохранить праздничные настройки"}
            </Button>
            <Badge variant={draft.enabled ? "default" : "secondary"}>
              {draft.enabled
                ? "Включится по расписанию"
                : "Праздничный режим выключен"}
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
  const holidaySettingsQuery = useQuery({
    queryKey: holidaySettingsQueryKey,
    queryFn: getHomepageHolidayPresentationSettings,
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

  const saveHolidayMutation = useMutation({
    mutationFn: saveHomepageHolidayPresentationSettings,
    onSuccess: async (data) => {
      if (data) queryClient.setQueryData(holidaySettingsQueryKey, data)
      await queryClient.invalidateQueries({
        queryKey: ["public-homepage-announcement"],
      })
      toast.success("Праздничные настройки сохранены.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось сохранить праздничные настройки. Попробуйте ещё раз."
      ),
  })

  return (
    <WorkspaceLayout
      title="Вывеска на главной"
      description="Настройте объявление, новогоднюю плашку и праздничный график."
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
        {holidaySettingsQuery.isPending ? (
          <LoadingState label="Загружаем праздничные настройки…" />
        ) : holidaySettingsQuery.isError || !holidaySettingsQuery.data ? (
          <ErrorState
            onRetry={() => void holidaySettingsQuery.refetch()}
            label="Не удалось загрузить праздничные настройки."
          />
        ) : (
          <HolidayPresentationEditor
            key={holidaySettingsQuery.data.updatedAt ?? "new-holiday-settings"}
            initial={holidaySettingsQuery.data}
            pending={saveHolidayMutation.isPending}
            onSave={(input) => saveHolidayMutation.mutate(input)}
          />
        )}
      </div>
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/announcement")({
  component: AnnouncementPage,
})
