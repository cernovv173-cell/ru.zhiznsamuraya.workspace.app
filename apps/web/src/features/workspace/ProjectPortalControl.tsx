import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import {
  CheckCircle2,
  Clipboard,
  ExternalLink,
  Link2,
  MessageCircle,
  Send,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Unlink,
} from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  createProjectPortal,
  createProjectPortalMaxPairing,
  formatDateTime,
  getProjectPortalMaxStatus,
  revokeProjectPortal,
  revokeProjectPortalMaxLink,
  sendProjectPortalMaxLink,
  setupProjectPortalMaxWebhook,
} from "@/features/workspace/workspace.api"

export const ProjectPortalControl = ({
  projectId,
  hasActiveShare,
  expiresAt,
}: {
  projectId: string
  hasActiveShare: boolean
  expiresAt: string | null
}) => {
  const queryClient = useQueryClient()
  const [expiresInDays, setExpiresInDays] = useState(7)
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [shareToken, setShareToken] = useState<string | null>(null)
  const [clientPhone, setClientPhone] = useState("")
  const [pairingUrl, setPairingUrl] = useState<string | null>(null)
  const [pairingExpiresAt, setPairingExpiresAt] = useState<string | null>(null)
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState(false)

  const maxStatusQuery = useQuery({
    queryKey: ["project-portal-max", projectId],
    queryFn: ({ signal }) => getProjectPortalMaxStatus(projectId, signal),
  })
  const refreshMaxStatus = () =>
    queryClient.invalidateQueries({
      queryKey: ["project-portal-max", projectId],
    })

  const createMutation = useMutation({
    mutationFn: () => createProjectPortal(projectId, expiresInDays),
    onSuccess: async ({ token }) => {
      const url = new URL("/portal", window.location.origin)
      url.hash = token
      setShareToken(token)
      setShareUrl(url.toString())
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setConfirmRotate(false)
      toast.success("Ссылка для клиента готова.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось создать ссылку."
      ),
  })
  const revokeMutation = useMutation({
    mutationFn: () => revokeProjectPortal(projectId),
    onSuccess: async () => {
      setShareUrl(null)
      setShareToken(null)
      setConfirmRevoke(false)
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      toast.success("Доступ клиента закрыт.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось отозвать ссылку."
      ),
  })
  const setupMaxMutation = useMutation({
    mutationFn: setupProjectPortalMaxWebhook,
    onSuccess: async () => {
      await refreshMaxStatus()
      toast.success("MAX-бот подключён к порталу.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось подключить MAX."
      ),
  })
  const pairingMutation = useMutation({
    mutationFn: () => createProjectPortalMaxPairing(projectId),
    onSuccess: ({ link, expiresAt: linkExpiresAt }) => {
      setPairingUrl(link)
      setPairingExpiresAt(linkExpiresAt)
      toast.success("Одноразовая ссылка для привязки готова.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось создать приглашение."
      ),
  })
  const sendMaxMutation = useMutation({
    mutationFn: () => {
      if (!shareToken) throw new Error("Сначала создайте ссылку для клиента.")
      return sendProjectPortalMaxLink(projectId, shareToken)
    },
    onSuccess: async () => {
      await refreshMaxStatus()
      toast.success("Ссылка отправлена клиенту в MAX.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось отправить ссылку в MAX."
      ),
  })
  const unlinkMaxMutation = useMutation({
    mutationFn: () => revokeProjectPortalMaxLink(projectId),
    onSuccess: async () => {
      setPairingUrl(null)
      await refreshMaxStatus()
      toast.success("Привязка MAX к клиенту удалена.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось удалить привязку MAX."
      ),
  })

  const issueLink = () => {
    if (hasActiveShare) setConfirmRotate(true)
    else createMutation.mutate()
  }
  const copyText = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(message)
    } catch {
      toast.error(
        "Не удалось скопировать. Выделите ссылку и скопируйте вручную."
      )
    }
  }
  const openSms = (url: string | null, purpose: "portal" | "pairing") => {
    if (!url) return
    const phone = clientPhone.trim().replace(/[^\d+]/gu, "")
    if (!phone) {
      toast.error("Укажите номер телефона клиента для SMS.")
      return
    }
    const message =
      purpose === "portal"
        ? `Здравствуйте! Вот временная ссылка на просмотр проекта (без возможности редактирования): ${url}`
        : `Здравствуйте! Откройте MAX-бота по ссылке, чтобы подключить его к проекту: ${url}`
    window.location.href = `sms:${phone}?body=${encodeURIComponent(message)}`
  }
  const maxStatus = maxStatusQuery.data

  return (
    <>
      <Card className="workspace-panel">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 sm:px-5">
          <div className="min-w-0">
            <p className="eyebrow">ДОСТУП ЗАКАЗЧИКА</p>
            <h2 className="mt-1 text-lg font-semibold">
              Страница проекта для клиента
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Клиент увидит этапы, сроки, согласованную стоимость и оплаты,
              запросы материалов и выбранные вами файлы. Внутренние расходы,
              заметки, контакты и доступы к регистраторам останутся закрытыми.
            </p>
          </div>
          <span className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs text-muted-foreground">
            {hasActiveShare ? (
              <ShieldCheck size={14} aria-hidden="true" />
            ) : (
              <ShieldOff size={14} aria-hidden="true" />
            )}
            {hasActiveShare ? "Ссылка действует" : "Нет активной ссылки"}
          </span>
        </div>
        <CardContent className="grid gap-4 p-4 pt-4 sm:p-5 sm:pt-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <Field>
              <FieldLabel htmlFor={`portal-expiry-${projectId}`}>
                Срок действия новой ссылки
              </FieldLabel>
              <select
                id={`portal-expiry-${projectId}`}
                className="form-select"
                value={expiresInDays}
                onChange={(event) =>
                  setExpiresInDays(Number(event.target.value))
                }
                disabled={createMutation.isPending}
              >
                <option value={7}>7 дней</option>
                <option value={14}>14 дней</option>
                <option value={30}>30 дней</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="rounded-lg"
                onClick={issueLink}
                disabled={createMutation.isPending || revokeMutation.isPending}
              >
                <Link2 data-icon="inline-start" size={15} />
                {createMutation.isPending
                  ? "Создаём…"
                  : hasActiveShare
                    ? "Заменить ссылку"
                    : "Создать ссылку"}
              </Button>
              {hasActiveShare && (
                <Button
                  type="button"
                  variant="ghost"
                  className="rounded-lg text-muted-foreground hover:text-destructive"
                  onClick={() => setConfirmRevoke(true)}
                  disabled={
                    revokeMutation.isPending || createMutation.isPending
                  }
                >
                  <ShieldOff data-icon="inline-start" size={15} />
                  Отозвать
                </Button>
              )}
            </div>
          </div>

          {hasActiveShare && expiresAt && (
            <p className="text-xs text-muted-foreground">
              Текущая ссылка истекает {formatDateTime(expiresAt)}. Её код нельзя
              восстановить после закрытия окна создания — можно выдать новый.
            </p>
          )}

          <div className="grid gap-2 sm:max-w-sm">
            <Field>
              <FieldLabel htmlFor={`portal-phone-${projectId}`}>
                Номер для подготовленного SMS
              </FieldLabel>
              <input
                id={`portal-phone-${projectId}`}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                className="form-input"
                placeholder="+7 …"
                value={clientPhone}
                onChange={(event) => setClientPhone(event.target.value)}
              />
            </Field>
            <p className="text-xs leading-relaxed text-muted-foreground">
              SMS откроется в приложении телефона с готовым текстом; проверьте и
              отправьте его сами. Номер не сохраняется.
            </p>
          </div>

          {shareUrl && (
            <div className="grid gap-3 rounded-xl border border-primary/15 bg-primary/5 p-3">
              <div>
                <p className="text-sm font-semibold">
                  Ссылка готова к отправке
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Это персональный доступ только для просмотра. Сам код виден
                  только в этом окне и исчезнет при перезагрузке страницы.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="rounded-lg"
                  onClick={() => void copyText(shareUrl, "Ссылка скопирована.")}
                >
                  <Clipboard data-icon="inline-start" size={14} />
                  Скопировать
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-lg"
                  onClick={() => openSms(shareUrl, "portal")}
                >
                  <Smartphone data-icon="inline-start" size={14} />
                  Подготовить SMS
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-lg"
                  onClick={() => sendMaxMutation.mutate()}
                  disabled={
                    !maxStatus?.webhookReady ||
                    !maxStatus.linked ||
                    sendMaxMutation.isPending
                  }
                >
                  <Send data-icon="inline-start" size={14} />
                  {sendMaxMutation.isPending
                    ? "Отправляем…"
                    : "Отправить в MAX"}
                </Button>
                <Button
                  asChild
                  size="sm"
                  variant="ghost"
                  className="rounded-lg"
                >
                  <a href={shareUrl} target="_blank" rel="noreferrer">
                    <ExternalLink data-icon="inline-start" size={14} />
                    Проверить страницу
                  </a>
                </Button>
              </div>
              {!maxStatus?.linked && (
                <p className="text-xs text-muted-foreground">
                  Чтобы отправить ссылку ботом, сначала привяжите чат клиента с
                  помощью одноразового приглашения ниже.
                </p>
              )}
            </div>
          )}

          <section className="grid gap-3 rounded-xl border border-border/70 p-3 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">Отправка через MAX</h3>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                  Клиент должен один раз открыть бота по приглашению. После
                  привязки вы сможете отправлять ссылку только по отдельному
                  нажатию.
                </p>
              </div>
              {maxStatus?.linked ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  Чат привязан
                </span>
              ) : null}
            </div>

            {maxStatus?.linkRequest && (
              <div
                className="grid gap-1 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3"
                role="status"
              >
                <p className="text-sm font-semibold">
                  Клиент запросил новую ссылку
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Запрос получен{" "}
                  {formatDateTime(maxStatus.linkRequest.requestedAt)}. Создайте
                  или замените временную ссылку и отправьте её в MAX — после
                  успешной отправки запрос исчезнет.
                </p>
              </div>
            )}
            {maxStatusQuery.isLoading && (
              <p className="text-xs text-muted-foreground" role="status">
                Проверяем подключение MAX…
              </p>
            )}
            {maxStatusQuery.isError && (
              <p className="text-xs text-destructive" role="alert">
                Не удалось проверить настройки MAX. Обновите страницу и
                попробуйте ещё раз.
              </p>
            )}
            {maxStatus && !maxStatus.webhookReady && (
              <div className="grid gap-2 rounded-lg bg-muted/40 p-3">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {!maxStatus.configured
                    ? "Токен бота или исходящее подключение MAX не настроены на сервере."
                    : !maxStatus.publicEndpointReady
                      ? "Для получения подтверждения от MAX нужен HTTPS-адрес API."
                      : maxStatus.botUsername
                        ? "Обновите подключение бота, чтобы включить меню, FAQ и запросы ссылок."
                        : "Подключите HTTPS-обработчик бота. Сторонние обработчики не заменяются."}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-fit rounded-lg"
                  onClick={() => setupMaxMutation.mutate()}
                  disabled={
                    !maxStatus.configured ||
                    !maxStatus.publicEndpointReady ||
                    setupMaxMutation.isPending
                  }
                >
                  <MessageCircle data-icon="inline-start" size={14} />
                  {setupMaxMutation.isPending
                    ? "Подключаем…"
                    : "Подключить MAX-бота"}
                </Button>
              </div>
            )}
            {maxStatus?.webhookReady && maxStatus.botUsername && (
              <p className="text-xs text-muted-foreground">
                Подключён бот @{maxStatus.botUsername}.
              </p>
            )}

            {maxStatus?.webhookReady && !maxStatus.linked && (
              <div className="grid gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-fit rounded-lg"
                  onClick={() => pairingMutation.mutate()}
                  disabled={pairingMutation.isPending}
                >
                  <Link2 data-icon="inline-start" size={14} />
                  {pairingMutation.isPending
                    ? "Создаём приглашение…"
                    : "Создать приглашение для клиента"}
                </Button>
                {pairingUrl && (
                  <div className="grid gap-2 rounded-lg bg-muted/40 p-3">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Ссылка действует 10 минут
                      {pairingExpiresAt
                        ? ` — до ${formatDateTime(pairingExpiresAt)}`
                        : ""}
                      . Отправьте её клиенту; он должен открыть MAX и начать
                      диалог с ботом.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="rounded-lg"
                        onClick={() =>
                          void copyText(pairingUrl, "Приглашение скопировано.")
                        }
                      >
                        <Clipboard data-icon="inline-start" size={14} />
                        Скопировать приглашение
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-lg"
                        onClick={() => openSms(pairingUrl, "pairing")}
                      >
                        <Smartphone data-icon="inline-start" size={14} />
                        Подготовить SMS
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {maxStatus?.linked && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="w-fit rounded-lg text-muted-foreground hover:text-destructive"
                onClick={() => unlinkMaxMutation.mutate()}
                disabled={unlinkMaxMutation.isPending}
              >
                <Unlink data-icon="inline-start" size={14} />
                {unlinkMaxMutation.isPending
                  ? "Удаляем…"
                  : "Отвязать чат клиента"}
              </Button>
            )}
          </section>
        </CardContent>
      </Card>

      <AlertDialog open={confirmRotate} onOpenChange={setConfirmRotate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Заменить ссылку клиента?</AlertDialogTitle>
            <AlertDialogDescription>
              Сразу после создания старая ссылка перестанет работать. Клиенту
              понадобится новая ссылка.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={createMutation.isPending}>
              Не менять
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={createMutation.isPending}
              onClick={(event) => {
                event.preventDefault()
                createMutation.mutate()
              }}
            >
              {createMutation.isPending ? "Создаём…" : "Заменить ссылку"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmRevoke} onOpenChange={setConfirmRevoke}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Закрыть доступ клиента?</AlertDialogTitle>
            <AlertDialogDescription>
              Ссылка перестанет работать сразу. Чтобы вернуть доступ,
              потребуется создать и отправить новую.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revokeMutation.isPending}>
              Оставить доступ
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={revokeMutation.isPending}
              onClick={(event) => {
                event.preventDefault()
                revokeMutation.mutate()
              }}
            >
              {revokeMutation.isPending ? "Закрываем…" : "Отозвать доступ"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
