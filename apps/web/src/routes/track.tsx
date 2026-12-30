import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { Clock3, LoaderCircle, ShieldCheck } from "lucide-react"

import { BrandMark } from "@/components/BrandMark"
import { Card, CardContent } from "@/components/ui/card"
import {
  getPublicOrderTrackingStatus,
  type PublicOrderTrackingStatus,
} from "@/features/order-tracking/order-tracking.api"

const statusLabels: Record<PublicOrderTrackingStatus["status"], string> = {
  ACCEPTED: "В работе",
  REVISION: "На доработке",
  COMPLETED: "Завершён",
}

const formatDateTime = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "—"
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date)
}

const TrackPage = () => {
  const [token] = useState(() =>
    typeof window === "undefined" ? "" : window.location.hash.slice(1)
  )
  const [result, setResult] = useState<PublicOrderTrackingStatus | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(Boolean(token))

  useEffect(() => {
    if (token) {
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${window.location.search}`
      )
    }
    if (!token) return

    const controller = new AbortController()
    getPublicOrderTrackingStatus(token, controller.signal)
      .then(setResult)
      .catch((reason: unknown) => {
        if (reason instanceof Error && reason.name === "AbortError") return
        setError(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [token])

  return (
    <main className="grid min-h-svh place-content-center bg-[linear-gradient(145deg,#f8eef6_0%,#faf5fb_50%,#eef3ef_100%)] px-4 py-8 sm:px-6">
      <div className="grid w-full max-w-xl gap-5">
        <header className="flex items-center justify-center gap-3 text-center">
          <BrandMark className="brand-symbol-small" />
          <div className="text-left">
            <p className="text-sm font-semibold">Жизнь самурая</p>
            <p className="text-xs text-muted-foreground">Проверка статуса</p>
          </div>
        </header>
        <Card className="overflow-hidden rounded-2xl border-border/70 bg-card/95 shadow-xl shadow-foreground/5">
          <div className="border-b border-border/70 bg-primary/5 px-5 py-5 sm:px-7 sm:py-6">
            <p className="eyebrow">ИНФОРМАЦИЯ ДЛЯ ЗАКАЗЧИКА</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Статус заказа
            </h1>
          </div>
          <CardContent className="grid gap-4 p-5 sm:p-7">
            {!token && (
              <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
                В ссылке нет кода доступа. Попросите администратора прислать
                актуальную ссылку.
              </div>
            )}
            {loading && (
              <div
                className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"
                role="status"
              >
                <LoaderCircle
                  size={17}
                  className="animate-spin"
                  aria-hidden="true"
                />
                Проверяем ссылку…
              </div>
            )}
            {error && !loading && (
              <div
                className="grid justify-items-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-5 py-7 text-center text-amber-950"
                role="alert"
              >
                <ShieldCheck size={23} aria-hidden="true" />
                <h2 className="font-semibold">
                  Ссылка недействительна или срок её действия истёк
                </h2>
                <p className="max-w-md text-sm leading-relaxed">
                  Попросите администратора проверить срок действия ссылки или
                  подготовить новую.
                </p>
              </div>
            )}
            {result && !loading && !error && (
              <>
                <section
                  className="grid gap-3 sm:grid-cols-2"
                  aria-label="Статус заказа"
                >
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Текущий статус
                    </p>
                    <p className="mt-2 font-semibold">
                      {statusLabels[result.status]}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      <Clock3 size={13} aria-hidden="true" />
                      Обновлено
                    </p>
                    <p className="mt-2 font-semibold">
                      {formatDateTime(result.updatedAt)}
                    </p>
                  </div>
                </section>
                <p className="text-center text-xs text-muted-foreground">
                  Ссылка действует до {formatDateTime(result.expiresAt)}.
                </p>
              </>
            )}
          </CardContent>
        </Card>
        <p className="text-center text-xs text-muted-foreground">
          Страница показывает только текущий статус заказа.
        </p>
      </div>
    </main>
  )
}

export const Route = createFileRoute("/track")({ component: TrackPage })
