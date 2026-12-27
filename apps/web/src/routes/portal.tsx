import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import {
  Clock3,
  Download,
  FileText,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react"

import { BrandMark } from "@/components/BrandMark"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  downloadPublicPortalFile,
  formatDate,
  formatDateTime,
  getPublicProjectPortal,
  type PublicProjectPortal,
} from "@/features/workspace/workspace.api"

const statusLabels: Record<PublicProjectPortal["status"], string> = {
  ACCEPTED: "В работе",
  REVISION: "На доработке",
  COMPLETED: "Завершён",
}

const fileSize = (value: string) => {
  const bytes = Number(value)
  if (!Number.isFinite(bytes) || bytes < 0) return ""
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

const PortalPage = () => {
  const [token] = useState(() =>
    typeof window === "undefined" ? "" : window.location.hash.slice(1)
  )
  const [project, setProject] = useState<PublicProjectPortal | null>(null)
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [loading, setLoading] = useState(Boolean(token))
  const [error, setError] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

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
    getPublicProjectPortal(token, controller.signal)
      .then((result) => {
        setProject(result.project)
        setExpiresAt(result.expiresAt)
      })
      .catch((reason: unknown) => {
        if (reason instanceof Error && reason.name === "AbortError") return
        setError(
          reason instanceof Error
            ? reason.message
            : "Не удалось открыть страницу проекта."
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [token])

  const downloadFile = async (fileId: string, fileName: string) => {
    setDownloadingId(fileId)
    try {
      const response = await downloadPublicPortalFile(token, fileId)
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null)
        const message =
          payload &&
          typeof payload === "object" &&
          "message" in payload &&
          typeof payload.message === "string"
            ? payload.message
            : "Ссылка устарела или файл больше недоступен."
        throw new Error(message)
      }
      const objectUrl = URL.createObjectURL(await response.blob())
      const anchor = document.createElement("a")
      anchor.href = objectUrl
      anchor.download = fileName
      anchor.rel = "noopener"
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Не удалось скачать файл."
      )
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <main className="grid min-h-svh place-items-center bg-[linear-gradient(145deg,#f8eef6_0%,#faf5fb_50%,#eef3ef_100%)] px-4 py-10 sm:px-6">
      <div className="grid w-full max-w-2xl gap-5">
        <header className="flex items-center justify-center gap-3 text-center">
          <BrandMark className="brand-symbol-small" />
          <div className="text-left">
            <p className="text-sm font-semibold">Жизнь самурая</p>
            <p className="text-xs text-muted-foreground">Страница проекта</p>
          </div>
        </header>
        <Card className="overflow-hidden rounded-2xl border-border/70 bg-card/95 shadow-xl shadow-foreground/5">
          <div className="border-b border-border/70 bg-primary/5 px-5 py-5 sm:px-7">
            <p className="eyebrow">ИНФОРМАЦИЯ ДЛЯ ЗАКАЗЧИКА</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              {project?.title ?? "Страница проекта"}
            </h1>
          </div>
          <CardContent className="grid gap-5 p-5 sm:p-7">
            {!token && (
              <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
                В ссылке нет кода доступа. Попросите владельца проекта прислать
                актуальную ссылку.
              </div>
            )}
            {loading && token && (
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
            {error && token && !loading && (
              <div
                className="grid justify-items-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-5 py-7 text-center text-amber-950"
                role="alert"
              >
                <ShieldCheck size={23} aria-hidden="true" />
                <h2 className="font-semibold">Не удалось открыть страницу</h2>
                <p className="max-w-md text-sm leading-relaxed">{error}</p>
                <p className="max-w-md text-xs leading-relaxed">
                  Попросите владельца проекта проверить срок действия ссылки или
                  выдать новую.
                </p>
              </div>
            )}
            {project && !loading && !error && (
              <>
                <section
                  className="grid gap-3 sm:grid-cols-2"
                  aria-label="Сведения о проекте"
                >
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Статус
                    </p>
                    <p className="mt-2 font-semibold">
                      {statusLabels[project.status]}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Срок проекта
                    </p>
                    <p className="mt-2 font-semibold">
                      {formatDate(project.deadlineAt)}
                    </p>
                  </div>
                </section>
                {project.nextAction && (
                  <section className="grid gap-1 rounded-xl border border-primary/15 bg-primary/5 p-4">
                    <h2 className="font-semibold">Следующий шаг</h2>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                      {project.nextAction}
                    </p>
                    {project.nextActionAt && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Clock3 size={13} aria-hidden="true" />
                        {formatDateTime(project.nextActionAt)}
                      </p>
                    )}
                  </section>
                )}
                <section className="grid gap-3">
                  <div>
                    <h2 className="font-semibold">Файлы проекта</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Здесь находятся только материалы, которыми владелец
                      проекта разрешил поделиться.
                    </p>
                  </div>
                  {project.files.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
                      Файлы для скачивания пока не добавлены.
                    </p>
                  ) : (
                    <ul className="grid gap-2">
                      {project.files.map((file) => (
                        <li
                          key={file.id}
                          className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/20 p-3"
                        >
                          <FileText
                            size={17}
                            className="shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium break-words">
                              {file.fileName}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {fileSize(file.sizeBytes)} · добавлен{" "}
                              {formatDate(file.createdAt)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="rounded-lg"
                            onClick={() =>
                              void downloadFile(file.id, file.fileName)
                            }
                            disabled={downloadingId === file.id}
                          >
                            <Download data-icon="inline-start" size={14} />
                            {downloadingId === file.id
                              ? "Скачиваем…"
                              : "Скачать"}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                {expiresAt && (
                  <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
                    <Clock3 size={13} aria-hidden="true" />
                    Ссылка действует до {formatDateTime(expiresAt)}
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          Эта страница доступна только по персональной ссылке и предназначена
          для ознакомления с проектом.
        </p>
      </div>
    </main>
  )
}

export const Route = createFileRoute("/portal")({ component: PortalPage })
