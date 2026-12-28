import { useMutation, useQuery } from "@tanstack/react-query"
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  LoaderCircle,
  Send,
  ShieldCheck,
} from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { getVkInboxStatus, publishVkPost } from "@/features/vk/vk-inbox.api"
import type { VkPostPayload } from "@/features/vk/vk-inbox.api"
import {
  getPortfolioItems,
  type WorkspacePortfolioItem,
} from "@/features/workspace/portfolio.api"

const MAX_WORKS = 5
const MAX_POST_LENGTH = 10_000
const MIN_SCHEDULE_DELAY_MS = 5 * 60_000

const toDateTimeLocal = (date: Date) => {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 16)
}

const workText = (work: WorkspacePortfolioItem) =>
  `Работа: ${work.title}\n${work.description.slice(0, 600)}`

const isSafeManagedImageUrl = (work: WorkspacePortfolioItem) =>
  work.canAttachToVk &&
  work.imageUrl === `/api/public/portfolio/${encodeURIComponent(work.id)}/image`

const buildPostPreview = (
  message: string,
  works: readonly WorkspacePortfolioItem[],
  attachedWorkIds: ReadonlySet<string>
) =>
  [
    message.trim(),
    ...works.filter((work) => !attachedWorkIds.has(work.id)).map(workText),
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MAX_POST_LENGTH)

const formatLocalDateTime = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ""
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

const WorkSkeleton = () => (
  <div className="grid gap-3 sm:grid-cols-2">
    {Array.from({ length: 2 }, (_, index) => (
      <Skeleton key={index} className="h-28 rounded-xl" />
    ))}
  </div>
)

const WorkOption = ({
  work,
  checked,
  disabled,
  willAttachPhoto,
  onCheckedChange,
}: {
  work: WorkspacePortfolioItem
  checked: boolean
  disabled: boolean
  willAttachPhoto: boolean
  onCheckedChange: (checked: boolean) => void
}) => {
  const safeImage = willAttachPhoto && isSafeManagedImageUrl(work)
  const inputId = `vk-work-${work.id}`

  return (
    <div
      className={`rounded-xl border transition-colors ${checked ? "border-primary/50 bg-primary/5" : "border-border/70 bg-background/70 hover:bg-muted/40"} ${disabled && !checked ? "opacity-55" : ""}`}
    >
      <Label
        htmlFor={inputId}
        className="flex cursor-pointer items-start gap-3 p-3"
      >
        <Checkbox
          id={inputId}
          checked={checked}
          disabled={disabled}
          onCheckedChange={(value) => onCheckedChange(value === true)}
          className="mt-1"
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-medium">
            <span className="min-w-0">{work.title}</span>
            {safeImage ? (
              <Badge variant="secondary" className="gap-1 text-[10px]">
                <ImagePlus size={12} aria-hidden="true" />
                Фото в пост
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px]">
                Текстом
              </Badge>
            )}
          </span>
          <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground">
            {work.description}
          </span>
        </span>
      </Label>
      {safeImage && work.imageUrl && (
        <img
          src={work.imageUrl}
          alt={`Фото работы «${work.title}»`}
          loading="lazy"
          className="mx-3 mb-3 aspect-[2/1] w-[calc(100%-1.5rem)] rounded-lg border border-border/60 object-cover"
        />
      )}
    </div>
  )
}

export const VkPostComposer = () => {
  const statusQuery = useQuery({
    queryKey: ["vk", "status"],
    queryFn: getVkInboxStatus,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })
  const portfolioQuery = useQuery({
    queryKey: ["portfolio-items"],
    queryFn: getPortfolioItems,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })
  const [message, setMessage] = useState("")
  const [selectedWorkIds, setSelectedWorkIds] = useState<string[]>([])
  const [scheduleEnabled, setScheduleEnabled] = useState(false)
  const [scheduleLocal, setScheduleLocal] = useState("")
  const [confirmationOpen, setConfirmationOpen] = useState(false)
  const [requestId, setRequestId] = useState("")
  const [currentTime, setCurrentTime] = useState(0)
  const [lastResult, setLastResult] = useState<{
    postUrl: string
    scheduledAt: string | null
  } | null>(null)

  useEffect(() => {
    const updateCurrentTime = () => setCurrentTime(Date.now())
    updateCurrentTime()
    const interval = window.setInterval(updateCurrentTime, 30_000)
    return () => window.clearInterval(interval)
  }, [])

  const works = portfolioQuery.data?.items.filter((item) => item.active) ?? []
  const selectedWorks = selectedWorkIds
    .map((id) => works.find((item) => item.id === id))
    .filter((item): item is WorkspacePortfolioItem => item !== undefined)
  const publishingConfigured = statusQuery.data?.publishingConfigured === true
  const photoPublishingConfigured =
    statusQuery.data?.photoPublishingConfigured === true
  const attachedWorkIds = new Set(
    photoPublishingConfigured
      ? selectedWorks
          .filter((work) => isSafeManagedImageUrl(work))
          .map((work) => work.id)
      : []
  )
  const previewText = buildPostPreview(message, selectedWorks, attachedWorkIds)
  const publishAt =
    scheduleEnabled && scheduleLocal ? new Date(scheduleLocal) : null
  const scheduleIsValid =
    !scheduleEnabled ||
    (publishAt !== null &&
      Number.isFinite(publishAt.getTime()) &&
      currentTime > 0 &&
      publishAt.getTime() >= currentTime + MIN_SCHEDULE_DELAY_MS)
  const publishAtIso =
    scheduleEnabled && scheduleIsValid && publishAt
      ? publishAt.toISOString()
      : null
  const payload: VkPostPayload = {
    requestId,
    message: message.trim(),
    workIds: selectedWorkIds,
    publishAt: publishAtIso,
  }
  const canSubmit =
    publishingConfigured &&
    previewText.trim().length > 0 &&
    scheduleIsValid &&
    !portfolioQuery.isPending

  const postMutation = useMutation({
    mutationFn: publishVkPost,
    retry: false,
    onSuccess: (result) => {
      setLastResult(result)
      setConfirmationOpen(false)
      toast.success(
        result.scheduledAt
          ? "Публикация добавлена в отложенные."
          : "Запись опубликована в сообществе VK."
      )
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось отправить публикацию."
      )
    },
  })
  const minimumScheduleLocal = currentTime
    ? toDateTimeLocal(new Date(currentTime + MIN_SCHEDULE_DELAY_MS))
    : ""
  const scheduleProblem =
    scheduleEnabled && (!scheduleLocal || !scheduleIsValid)
      ? "Выберите время минимум через пять минут от текущего."
      : null

  const toggleWork = (workId: string, checked: boolean) => {
    setRequestId(crypto.randomUUID())
    setLastResult(null)
    setSelectedWorkIds((current) => {
      if (checked) {
        if (current.includes(workId) || current.length >= MAX_WORKS)
          return current
        return [...current, workId]
      }
      return current.filter((id) => id !== workId)
    })
  }

  const requestConfirmation = () => {
    if (!canSubmit) return
    setLastResult(null)
    setConfirmationOpen(true)
  }

  const confirmPublish = () => {
    if (!canSubmit || postMutation.isPending) return
    const id = requestId || crypto.randomUUID()
    setRequestId(id)
    postMutation.mutate({ ...payload, requestId: id })
  }

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)]">
      <div className="grid min-w-0 content-start gap-4">
        {!statusQuery.isPending &&
          !statusQuery.isError &&
          !publishingConfigured && (
            <Alert>
              <ShieldCheck aria-hidden="true" />
              <AlertTitle>
                Предпросмотр готов, публикация пока отключена
              </AlertTitle>
              <AlertDescription>
                Для записи на стене нужен отдельный пользовательский ключ VK с
                правами на стену. Ключ сообщества, который читает входящие
                сообщения, остаётся отдельным. Ключи сохраняются только в
                серверных настройках; не вставляйте их в текст или чат.
              </AlertDescription>
            </Alert>
          )}
        {statusQuery.isError && (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>Не удалось проверить подключение VK</AlertTitle>
            <AlertDescription>
              Проверьте соединение с рабочей зоной и повторите попытку позже.
            </AlertDescription>
          </Alert>
        )}
        {statusQuery.data?.publishingConfigured &&
          !photoPublishingConfigured && (
            <Alert>
              <ImagePlus aria-hidden="true" />
              <AlertTitle>Фото не подключены</AlertTitle>
              <AlertDescription>
                Текстовые публикации доступны. Для загрузки изображений также
                нужны настроенное файловое хранилище и право VK на фотографии.
              </AlertDescription>
            </Alert>
          )}

        {postMutation.isError && (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>VK не подтвердил отправку</AlertTitle>
            <AlertDescription>
              {postMutation.error instanceof Error
                ? postMutation.error.message
                : "Не удалось получить подтверждение от VK."}
              <p className="mt-2">
                Если соединение оборвалось после отправки, сначала проверьте
                стену сообщества: ответ VK мог потеряться. Не нажимайте отправку
                повторно, пока не убедитесь, что записи нет.
              </p>
            </AlertDescription>
          </Alert>
        )}
        {lastResult && (
          <Alert>
            <CheckCircle2 aria-hidden="true" />
            <AlertTitle>
              {lastResult.scheduledAt
                ? `Запланировано на ${formatLocalDateTime(lastResult.scheduledAt)}`
                : "Опубликовано в сообществе"}
            </AlertTitle>
            <AlertDescription>
              <a
                href={lastResult.postUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4"
              >
                Открыть запись в VK
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            </AlertDescription>
          </Alert>
        )}

        <Card className="workspace-panel min-w-0">
          <CardHeader className="border-b border-border/60">
            <CardTitle>Текст публикации</CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="vk-post-message">Текст записи</FieldLabel>
                <Textarea
                  id="vk-post-message"
                  value={message}
                  onChange={(event) => {
                    setMessage(event.target.value)
                    setRequestId(crypto.randomUUID())
                    setLastResult(null)
                  }}
                  maxLength={MAX_POST_LENGTH}
                  placeholder="Напишите, что хотите рассказать о работе или услуге…"
                  rows={7}
                  className="min-h-36 resize-y"
                />
                <FieldDescription>
                  Можно оставить пустым, если добавляете работу: её описание
                  попадёт в публикацию, если фотография не загружается.
                </FieldDescription>
                <p className="text-right text-xs text-muted-foreground">
                  {message.length.toLocaleString("ru-RU")} /{" "}
                  {MAX_POST_LENGTH.toLocaleString("ru-RU")}
                </p>
              </Field>

              <FieldSet className="gap-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">
                      Добавить работы из портфолио
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Выберите до {MAX_WORKS}; запись покажет фото или описание
                      работы.
                    </p>
                  </div>
                  <Badge variant="outline">
                    {selectedWorks.length} / {MAX_WORKS}
                  </Badge>
                </div>

                {portfolioQuery.isPending ? (
                  <WorkSkeleton />
                ) : portfolioQuery.isError ? (
                  <div className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                    Не удалось загрузить портфолио. Обновите страницу и
                    попробуйте ещё раз.
                  </div>
                ) : works.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-4 text-sm leading-6 text-muted-foreground">
                    В портфолио пока нет активных работ. Сначала добавьте пример
                    в разделе «Работы», затем вернитесь сюда.
                  </div>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {works.map((work) => {
                      const checked = selectedWorkIds.includes(work.id)
                      return (
                        <WorkOption
                          key={work.id}
                          work={work}
                          checked={checked}
                          disabled={
                            !checked && selectedWorkIds.length >= MAX_WORKS
                          }
                          willAttachPhoto={
                            photoPublishingConfigured &&
                            isSafeManagedImageUrl(work)
                          }
                          onCheckedChange={(value) =>
                            toggleWork(work.id, value)
                          }
                        />
                      )
                    })}
                  </div>
                )}
              </FieldSet>

              <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-start gap-2.5">
                    <CalendarClock
                      size={17}
                      className="mt-0.5 text-primary"
                      aria-hidden="true"
                    />
                    <span>
                      <Label htmlFor="vk-post-schedule" className="font-medium">
                        Отложенная публикация
                      </Label>
                      <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                        Выключено — опубликовать после подтверждения.
                      </span>
                    </span>
                  </div>
                  <Switch
                    id="vk-post-schedule"
                    checked={scheduleEnabled}
                    onCheckedChange={(checked) => {
                      setScheduleEnabled(checked)
                      setRequestId(crypto.randomUUID())
                      setLastResult(null)
                    }}
                    aria-label="Включить отложенную публикацию"
                  />
                </div>
                {scheduleEnabled && (
                  <div className="mt-4 grid gap-2">
                    <Label htmlFor="vk-post-date">Дата и время</Label>
                    <input
                      id="vk-post-date"
                      type="datetime-local"
                      min={minimumScheduleLocal}
                      value={scheduleLocal}
                      onChange={(event) => {
                        setScheduleLocal(event.target.value)
                        setRequestId(crypto.randomUUID())
                        setLastResult(null)
                      }}
                      className="h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                    />
                    <p className="text-xs leading-5 text-muted-foreground">
                      Время указано в вашем местном часовом поясе. Расписание
                      проверяется VK; в списке отложенных записей его можно
                      уточнить.
                    </p>
                    {scheduleProblem && (
                      <p role="alert" className="text-xs text-destructive">
                        {scheduleProblem}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </FieldGroup>
          </CardContent>
        </Card>
      </div>

      <div className="grid min-w-0 content-start gap-4">
        <Card className="workspace-panel min-w-0">
          <CardHeader className="border-b border-border/60">
            <CardTitle className="flex items-center gap-2">
              <Send size={17} aria-hidden="true" />
              Предпросмотр
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 p-4 sm:p-5">
            <div className="rounded-xl border border-border/70 bg-background p-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                  ЖС
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">
                    Жизнь самурая
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {scheduleEnabled && scheduleLocal
                      ? `Отложенная · ${formatLocalDateTime(scheduleLocal)}`
                      : "Запись сообщества"}
                  </span>
                </span>
              </div>

              {previewText ? (
                <p className="text-sm leading-6 break-words whitespace-pre-wrap">
                  {previewText}
                </p>
              ) : attachedWorkIds.size > 0 ? (
                <p className="text-sm text-muted-foreground">
                  Публикация будет состоять из выбранных фотографий.
                </p>
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  Здесь появится текст записи и выбранные примеры.
                </p>
              )}

              {selectedWorks.some((work) => attachedWorkIds.has(work.id)) && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {selectedWorks
                    .filter((work) => attachedWorkIds.has(work.id))
                    .map((work) => (
                      <div
                        key={work.id}
                        className="overflow-hidden rounded-lg border border-border/70"
                      >
                        {work.imageUrl && (
                          <img
                            src={work.imageUrl}
                            alt={`Фото работы «${work.title}»`}
                            loading="lazy"
                            className="aspect-square w-full object-cover"
                          />
                        )}
                        <p className="line-clamp-2 p-2 text-xs font-medium">
                          {work.title}
                        </p>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {previewText.length > 0 && (
              <p className="text-right text-xs text-muted-foreground">
                {previewText.length.toLocaleString("ru-RU")} /{" "}
                {MAX_POST_LENGTH.toLocaleString("ru-RU")} знаков
              </p>
            )}

            <Button
              type="button"
              className="w-full"
              onClick={requestConfirmation}
              disabled={!canSubmit || postMutation.isPending}
            >
              {postMutation.isPending ? (
                <LoaderCircle
                  data-icon="inline-start"
                  className="animate-spin"
                />
              ) : scheduleEnabled ? (
                <CalendarClock data-icon="inline-start" />
              ) : (
                <Send data-icon="inline-start" />
              )}
              {publishingConfigured
                ? scheduleEnabled
                  ? "Проверить и запланировать"
                  : "Проверить и опубликовать"
                : "Публикация отключена"}
            </Button>
            <p className="text-xs leading-5 text-muted-foreground">
              Сначала откроется подтверждение с полным текстом. Самостоятельно
              ничего не отправляется.
            </p>
          </CardContent>
        </Card>

        {selectedWorks.length > 0 && (
          <Card className="workspace-panel border-primary/15 bg-card/80">
            <CardContent className="flex items-start gap-3 p-4">
              <ImagePlus
                size={17}
                className="mt-0.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <p className="text-sm leading-6 text-muted-foreground">
                {attachedWorkIds.size > 0
                  ? `${attachedWorkIds.size} фото добавится во вложения. Остальные выбранные работы будут описаны текстом.`
                  : "Выбранные работы будут включены в запись как заголовок и краткое описание."}
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      <AlertDialog
        open={confirmationOpen}
        onOpenChange={(open) => {
          if (!postMutation.isPending) setConfirmationOpen(open)
        }}
      >
        <AlertDialogContent size="sm" className="max-h-[90dvh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {scheduleEnabled
                ? "Запланировать запись в VK?"
                : "Опубликовать запись в VK?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Будет отправлено в сообщество «Жизнь самурая»
              {scheduleEnabled && publishAt
                ? ` ${formatLocalDateTime(publishAt.toISOString())}`
                : " сразу"}
              . Это действие изменит содержимое сообщества.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="max-h-56 overflow-y-auto rounded-lg border bg-muted/30 p-3 text-sm">
            {previewText ? (
              <p className="leading-6 break-words whitespace-pre-wrap">
                {previewText}
              </p>
            ) : (
              <p className="text-muted-foreground">
                Текста нет — будут отправлены фотографии.
              </p>
            )}
            {selectedWorks
              .filter((work) => attachedWorkIds.has(work.id))
              .map((work) => (
                <div
                  key={work.id}
                  className="mt-2 flex items-center gap-2 text-xs"
                >
                  <ImagePlus size={14} aria-hidden="true" />
                  <span className="truncate">Фото: {work.title}</span>
                </div>
              ))}
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={postMutation.isPending}>
              Отмена
            </AlertDialogCancel>
            <Button
              type="button"
              onClick={confirmPublish}
              disabled={!canSubmit || postMutation.isPending}
            >
              {postMutation.isPending ? (
                <LoaderCircle
                  data-icon="inline-start"
                  className="animate-spin"
                />
              ) : scheduleEnabled ? (
                <CalendarClock data-icon="inline-start" />
              ) : (
                <Send data-icon="inline-start" />
              )}
              {postMutation.isPending
                ? "Отправляем…"
                : scheduleEnabled
                  ? "Подтвердить расписание"
                  : "Подтвердить публикацию"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
