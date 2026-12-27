import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import {
  Clipboard,
  ExternalLink,
  Link2,
  ShieldCheck,
  ShieldOff,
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
  formatDateTime,
  revokeProjectPortal,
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
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState(false)

  const createMutation = useMutation({
    mutationFn: () => createProjectPortal(projectId, expiresInDays),
    onSuccess: async ({ token }) => {
      const url = new URL("/portal", window.location.origin)
      url.hash = token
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
      setConfirmRevoke(false)
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      toast.success("Доступ клиента закрыт.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось отозвать ссылку."
      ),
  })

  const issueLink = () => {
    if (hasActiveShare) setConfirmRotate(true)
    else createMutation.mutate()
  }
  const copyLink = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.success("Ссылка скопирована.")
    } catch {
      toast.error(
        "Не удалось скопировать. Выделите ссылку и скопируйте вручную."
      )
    }
  }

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
              Клиент увидит статус, срок, следующий шаг и только те файлы,
              которые вы отдельно отметите. Финансы, задачи, заметки и контакты
              останутся закрытыми.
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
        <CardContent className="grid gap-3 p-4 pt-4 sm:p-5 sm:pt-4">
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
          {shareUrl && (
            <div className="grid gap-2 rounded-xl border border-primary/15 bg-primary/5 p-3">
              <p className="text-sm font-semibold">Скопируйте ссылку сейчас</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Это секретный доступ только для чтения. Не отправляйте ссылку в
                общий чат. Она исчезнет из этого окна при перезагрузке страницы.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="rounded-lg"
                  onClick={() => void copyLink()}
                >
                  <Clipboard data-icon="inline-start" size={14} />
                  Скопировать ссылку
                </Button>
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="rounded-lg"
                >
                  <a href={shareUrl} target="_blank" rel="noreferrer">
                    <ExternalLink data-icon="inline-start" size={14} />
                    Проверить страницу
                  </a>
                </Button>
              </div>
            </div>
          )}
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
