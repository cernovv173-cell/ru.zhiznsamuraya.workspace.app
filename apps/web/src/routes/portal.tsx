import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  Download,
  FileText,
  LoaderCircle,
  ShieldCheck,
  WalletCards,
} from "lucide-react"

import { BrandMark } from "@/components/BrandMark"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { PortalHolidaySection } from "@/features/workspace/PortalHolidaySection"
import {
  downloadPublicPortalFile,
  formatDate,
  formatDateTime,
  getPublicProjectPortal,
  type PublicProjectPortal,
  type PublicProjectPortalHoliday,
} from "@/features/workspace/workspace.api"

const statusLabels: Record<PublicProjectPortal["status"], string> = {
  ACCEPTED: "В работе",
  REVISION: "На доработке",
  COMPLETED: "Завершён",
}
const paymentLabels: Record<PublicProjectPortal["payments"][number]["kind"], string> = {
  ADVANCE: "Аванс",
  PARTIAL: "Промежуточная оплата",
  FINAL: "Финальная оплата",
}
const approvalLabels: Record<
  PublicProjectPortal["approvals"][number]["status"],
  string
> = {
  WAITING: "Ожидает согласования",
  APPROVED: "Согласовано",
  CHANGES_REQUESTED: "Нужны изменения",
}

const money = (kopecks: string) => {
  const value = Number(kopecks) / 100
  if (!Number.isFinite(value)) return "—"
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 2,
  }).format(value)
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
  const [holiday, setHoliday] = useState<PublicProjectPortalHoliday | null>(
    null
  )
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
        setHoliday(result.holiday)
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
    <main className="min-h-svh bg-[linear-gradient(145deg,#f8eef6_0%,#faf5fb_50%,#eef3ef_100%)] px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto grid w-full max-w-3xl gap-5">
        <header className="flex items-center justify-center gap-3 text-center">
          <BrandMark className="brand-symbol-small" />
          <div className="text-left">
            <p className="text-sm font-semibold">Жизнь самурая</p>
            <p className="text-xs text-muted-foreground">Страница проекта</p>
          </div>
        </header>
        <Card className="overflow-hidden rounded-2xl border-border/70 bg-card/95 shadow-xl shadow-foreground/5">
          <div className="border-b border-border/70 bg-primary/5 px-5 py-5 sm:px-7 sm:py-6">
            <p className="eyebrow">ИНФОРМАЦИЯ ДЛЯ ЗАКАЗЧИКА</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              {project?.title ?? "Страница проекта"}
            </h1>
            {project && (
              <p className="mt-2 text-sm text-muted-foreground">
                Обзор проекта для ознакомления — редактирование недоступно.
              </p>
            )}
          </div>
          <CardContent className="grid gap-6 p-5 sm:p-7">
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
                {holiday && (
                  <PortalHolidaySection project={project} holiday={holiday} />
                )}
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

                {project.stages.length > 0 && (
                  <section className="grid gap-3 rounded-xl border border-border/70 bg-muted/10 p-4" aria-labelledby="portal-stages">
                    <h2 id="portal-stages" className="font-semibold">Этапы проекта</h2>
                    <ol className="grid gap-2">
                      {project.stages.map((stage, index) => (
                        <li key={stage.id} className="flex items-center gap-3 rounded-lg bg-background/70 px-3 py-2.5">
                          <span className={stage.status === "DONE" ? "grid size-7 place-items-center rounded-full bg-emerald-100 text-emerald-700" : "grid size-7 place-items-center rounded-full bg-muted text-muted-foreground"}>
                            {stage.status === "DONE" ? <CheckCircle2 size={16} aria-hidden="true" /> : index + 1}
                          </span>
                          <span className="min-w-0 flex-1 text-sm font-medium">{stage.title}</span>
                          <span className="text-xs text-muted-foreground">
                            {stage.status === "DONE" ? "Готово" : stage.status === "IN_PROGRESS" ? "В работе" : "Дальше"}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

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

                <section className="grid gap-3" aria-labelledby="portal-finances">
                  <div className="flex items-center gap-2">
                    <WalletCards size={18} className="text-primary" aria-hidden="true" />
                    <h2 id="portal-finances" className="font-semibold">
                      Согласованная стоимость и оплаты
                    </h2>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
                      <p className="text-xs text-muted-foreground">Стоимость</p>
                      <p className="mt-1 font-semibold">{money(project.totalKopecks)}</p>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
                      <p className="text-xs text-muted-foreground">Оплачено</p>
                      <p className="mt-1 font-semibold">{money(project.paidKopecks)}</p>
                    </div>
                    <div className="rounded-xl border border-primary/15 bg-primary/5 p-4">
                      <p className="text-xs text-muted-foreground">Остаток</p>
                      <p className="mt-1 font-semibold">{money(project.balanceKopecks)}</p>
                    </div>
                  </div>

                  {project.estimateItems.length > 0 && (
                    <div className="grid gap-2">
                      <h3 className="text-sm font-semibold">Состав сметы</h3>
                      <ul className="grid gap-2">
                        {project.estimateItems.map((item) => (
                          <li
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 px-4 py-3 text-sm"
                          >
                            <span>{item.title}</span>
                            <span className="font-medium">{money(item.amountKopecks)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="grid gap-2">
                    <h3 className="text-sm font-semibold">График оплат</h3>
                    {project.paymentStages.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-border px-4 py-4 text-sm text-muted-foreground">
                        Этапы оплаты пока не указаны.
                      </p>
                    ) : (
                      <ul className="grid gap-2">
                        {project.paymentStages.map((stage) => (
                          <li
                            key={stage.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 px-4 py-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium">{stage.title}</p>
                              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                {stage.paidAt ? (
                                  <CheckCircle2 size={13} aria-hidden="true" />
                                ) : (
                                  <CalendarClock size={13} aria-hidden="true" />
                                )}
                                {stage.paidAt
                                  ? `Оплачено ${formatDate(stage.paidAt)}`
                                  : `Плановая дата: ${formatDate(stage.dueAt)}`}
                              </p>
                            </div>
                            <span className="text-sm font-semibold">{money(stage.amountKopecks)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {project.payments.length > 0 && (
                    <div className="grid gap-2">
                      <h3 className="text-sm font-semibold">Полученные оплаты</h3>
                      <ul className="grid gap-2">
                        {project.payments.map((payment) => (
                          <li
                            key={payment.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 px-4 py-3 text-sm"
                          >
                            <span className="text-muted-foreground">
                              {paymentLabels[payment.kind]} · {formatDate(payment.paidAt)}
                            </span>
                            <span className="font-medium">{money(payment.amountKopecks)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>

                {project.approvals.length > 0 && (
                  <section className="grid gap-3" aria-labelledby="portal-approvals">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={18} className="text-primary" aria-hidden="true" />
                      <h2 id="portal-approvals" className="font-semibold">
                        Согласования
                      </h2>
                    </div>
                    <ul className="grid gap-2">
                      {project.approvals.map((approval) => (
                        <li
                          key={approval.id}
                          className="grid gap-2 rounded-xl border border-border/70 p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h3 className="font-medium">{approval.title}</h3>
                            <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                              {approvalLabels[approval.status]}
                            </span>
                          </div>
                          {approval.details && (
                            <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                              {approval.details}
                            </p>
                          )}
                          {approval.respondedAt && (
                            <p className="text-xs text-muted-foreground">
                              Обновлено {formatDate(approval.respondedAt)}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {project.materials.length > 0 && (
                  <section className="grid gap-3" aria-labelledby="portal-materials">
                    <div className="flex items-center gap-2">
                      <FileText size={18} className="text-primary" aria-hidden="true" />
                      <h2 id="portal-materials" className="font-semibold">
                        Материалы для проекта
                      </h2>
                    </div>
                    <ul className="grid gap-2">
                      {project.materials.map((material) => (
                        <li
                          key={material.id}
                          className="grid gap-2 rounded-xl border border-border/70 p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h3 className="font-medium">{material.title}</h3>
                            <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                              {material.status === "RECEIVED" ? "Получено" : "Ожидается"}
                            </span>
                          </div>
                          {material.details && (
                            <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                              {material.details}
                            </p>
                          )}
                          {material.status === "WAITING" && material.dueAt && (
                            <p className="text-xs text-muted-foreground">
                              Желательно до {formatDate(material.dueAt)}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {project.changeRequests.length > 0 && (
                  <section className="grid gap-3" aria-labelledby="portal-changes">
                    <h2 id="portal-changes" className="font-semibold">
                      Согласованные изменения
                    </h2>
                    <ul className="grid gap-2">
                      {project.changeRequests.map((change) => (
                        <li
                          key={change.id}
                          className="grid gap-2 rounded-xl border border-border/70 p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h3 className="font-medium">{change.title}</h3>
                            <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                              {change.status === "COMPLETED" ? "Выполнено" : "Согласовано"}
                            </span>
                          </div>
                          {change.description && (
                            <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                              {change.description}
                            </p>
                          )}
                          {(change.extraCostKopecks || change.extraDays > 0) && (
                            <p className="text-xs text-muted-foreground">
                              {change.extraCostKopecks
                                ? `Доплата: ${money(change.extraCostKopecks)}`
                                : ""}
                              {change.extraCostKopecks && change.extraDays > 0 ? " · " : ""}
                              {change.extraDays > 0 ? `Срок: +${change.extraDays} дн.` : ""}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <section className="grid gap-3" aria-labelledby="portal-files">
                  <div>
                    <h2 id="portal-files" className="font-semibold">Файлы проекта</h2>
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
                            <p className="text-sm font-medium break-words">{file.fileName}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {fileSize(file.sizeBytes)} · добавлен {formatDate(file.createdAt)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="rounded-lg"
                            onClick={() => void downloadFile(file.id, file.fileName)}
                            disabled={downloadingId === file.id}
                          >
                            <Download data-icon="inline-start" size={14} />
                            {downloadingId === file.id ? "Скачиваем…" : "Скачать"}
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
          Эта страница доступна только по персональной ссылке. Действия по
          проекту можно согласовать с его владельцем.
        </p>
      </div>
    </main>
  )
}

export const Route = createFileRoute("/portal")({ component: PortalPage })
