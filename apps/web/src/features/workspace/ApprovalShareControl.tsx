import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { Copy, Link2, RefreshCw, ShieldOff } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  createApprovalShare,
  formatDateTime,
  revokeApprovalShare,
} from "@/features/workspace/workspace.api"

export const ApprovalShareControl = ({
  projectId,
  approvalId,
  hasActiveShare,
  shareExpiresAt,
}: {
  projectId: string
  approvalId: string
  hasActiveShare: boolean
  shareExpiresAt: string | null
}) => {
  const queryClient = useQueryClient()
  const [expiresInDays, setExpiresInDays] = useState(7)
  const [shareUrl, setShareUrl] = useState("")
  const createMutation = useMutation({
    mutationFn: () => createApprovalShare(projectId, approvalId, expiresInDays),
    onSuccess: async ({ token }) => {
      const url = new URL("/approval", window.location.origin)
      url.hash = token
      setShareUrl(url.toString())
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      toast.success(
        "Одноразовая ссылка создана. Скопируйте и отправьте её клиенту."
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось создать ссылку."
      ),
  })
  const revokeMutation = useMutation({
    mutationFn: () => revokeApprovalShare(projectId, approvalId),
    onSuccess: async () => {
      setShareUrl("")
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      toast.success("Ссылка отозвана.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось отозвать ссылку."
      ),
  })

  const copyLink = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.success("Ссылка скопирована.")
    } catch {
      toast.error(
        "Не удалось скопировать автоматически — выделите ссылку и скопируйте её вручную."
      )
    }
  }

  return (
    <div className="grid gap-2 rounded-lg border border-primary/15 bg-primary/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Link2 size={15} className="text-primary" aria-hidden="true" />
          <span>Страница для клиента</span>
        </div>
        {hasActiveShare && (
          <span className="text-xs text-muted-foreground">
            Действует до {formatDateTime(shareExpiresAt)}
          </span>
        )}
      </div>
      {hasActiveShare && !shareUrl && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Активная ссылка уже создана, но её секретную часть нельзя восстановить
          здесь. Создайте новую, чтобы скопировать ссылку — прежняя сразу
          перестанет работать.
        </p>
      )}
      {shareUrl && (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Input
            readOnly
            value={shareUrl}
            aria-label="Одноразовая ссылка согласования"
            onFocus={(event) => event.currentTarget.select()}
            className="h-9 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={() => void copyLink()}
          >
            <Copy data-icon="inline-start" size={14} />
            Скопировать
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Срок ссылки
          <select
            className="form-select h-8 min-w-24 rounded-lg px-2 text-xs"
            value={expiresInDays}
            onChange={(event) => setExpiresInDays(Number(event.target.value))}
            aria-label="Срок действия ссылки"
          >
            {[1, 7, 14, 30].map((days) => (
              <option key={days} value={days}>
                {days} дн.
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          size="sm"
          className="h-8 rounded-lg"
          onClick={() => createMutation.mutate()}
          disabled={createMutation.isPending}
        >
          {hasActiveShare ? (
            <RefreshCw data-icon="inline-start" size={14} />
          ) : (
            <Link2 data-icon="inline-start" size={14} />
          )}
          {createMutation.isPending
            ? "Создаём…"
            : hasActiveShare
              ? "Обновить ссылку"
              : "Создать ссылку"}
        </Button>
        {hasActiveShare && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 rounded-lg text-muted-foreground hover:text-destructive"
            onClick={() => revokeMutation.mutate()}
            disabled={revokeMutation.isPending}
          >
            <ShieldOff data-icon="inline-start" size={14} />
            {revokeMutation.isPending ? "Отзываем…" : "Отозвать"}
          </Button>
        )}
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Клиент увидит только это согласование. Ссылка работает один раз и
        закрывается после ответа или окончания срока.
      </p>
    </div>
  )
}
