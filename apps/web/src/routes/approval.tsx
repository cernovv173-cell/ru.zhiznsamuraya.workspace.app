import { useMutation, useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import {
  Check,
  Clock3,
  LoaderCircle,
  MessageSquareText,
  ShieldCheck,
  X,
} from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import {
  formatDateTime,
  getPublicApproval,
  submitPublicApproval,
} from "@/features/workspace/workspace.api"

const ApprovalPage = () => {
  const [token] = useState(() =>
    typeof window === "undefined" ? "" : window.location.hash.slice(1)
  )
  useEffect(() => {
    if (!token) return
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}`
    )
  }, [token])
  const [comment, setComment] = useState("")
  const [submittedDecision, setSubmittedDecision] = useState<
    "APPROVED" | "CHANGES_REQUESTED" | null
  >(null)
  const query = useQuery({
    queryKey: ["public-approval", token],
    queryFn: () => getPublicApproval(token),
    enabled: Boolean(token),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const respondMutation = useMutation({
    mutationFn: (decision: "APPROVED" | "CHANGES_REQUESTED") =>
      submitPublicApproval(token, decision, comment.trim()),
    onSuccess: (_response, decision) => setSubmittedDecision(decision),
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось отправить ответ."
      ),
  })

  const approval = query.data?.approval
  const submit = (decision: "APPROVED" | "CHANGES_REQUESTED") => {
    if (decision === "CHANGES_REQUESTED" && !comment.trim()) {
      toast.error("Напишите, что нужно изменить.")
      return
    }
    respondMutation.mutate(decision)
  }

  return (
    <main className="grid min-h-svh place-items-center bg-[linear-gradient(145deg,#f7f3eb_0%,#f9f8f4_50%,#eef3ef_100%)] px-4 py-10 sm:px-6">
      <div className="grid w-full max-w-2xl gap-5">
        <header className="flex items-center justify-center gap-3 text-center">
          <span className="brand-symbol brand-symbol-small" aria-hidden="true">
            武
          </span>
          <div className="text-left">
            <p className="text-sm font-semibold">Жизнь самурая</p>
            <p className="text-xs text-muted-foreground">
              Страница согласования
            </p>
          </div>
        </header>
        <Card className="overflow-hidden rounded-2xl border-border/70 bg-card/95 shadow-xl shadow-foreground/5">
          <div className="border-b border-border/70 bg-primary/5 px-5 py-5 sm:px-7">
            <p className="eyebrow">ОТВЕТ КЛИЕНТА</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Согласование проекта
            </h1>
            {approval && (
              <p className="mt-1 text-sm text-muted-foreground">
                {approval.projectTitle}
              </p>
            )}
          </div>
          <CardContent className="grid gap-5 p-5 sm:p-7">
            {!token && (
              <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
                В ссылке нет кода доступа. Попросите администратора проекта
                прислать актуальную ссылку.
              </div>
            )}
            {query.isPending && token && (
              <div
                className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"
                role="status"
              >
                <LoaderCircle
                  size={17}
                  className="animate-spin"
                  aria-hidden="true"
                />{" "}
                Проверяем ссылку…
              </div>
            )}
            {query.isError && token && (
              <div className="grid justify-items-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-5 py-7 text-center text-amber-950">
                <ShieldCheck size={23} aria-hidden="true" />
                <h2 className="font-semibold">Ссылка не действует</h2>
                <p className="max-w-md text-sm leading-relaxed">
                  Она могла истечь, быть отозвана или уже использована.
                  Попросите администратора выдать новую.
                </p>
              </div>
            )}
            {approval && !submittedDecision && (
              <>
                <section className="grid gap-2 rounded-xl border border-border/70 bg-muted/20 p-4">
                  <h2 className="text-lg font-semibold">{approval.title}</h2>
                  {approval.details ? (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                      {approval.details}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Дополнительного описания нет.
                    </p>
                  )}
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock3 size={13} aria-hidden="true" /> Ответить до{" "}
                    {formatDateTime(approval.expiresAt)}
                  </p>
                </section>
                <div className="grid gap-2">
                  <label
                    htmlFor="client-approval-comment"
                    className="text-sm font-medium"
                  >
                    Комментарий или пожелания
                  </label>
                  <Textarea
                    id="client-approval-comment"
                    maxLength={2000}
                    rows={4}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder="Если нужны изменения, напишите здесь, что поправить"
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    className="h-11 rounded-xl"
                    onClick={() => submit("APPROVED")}
                    disabled={respondMutation.isPending}
                  >
                    <Check data-icon="inline-start" size={16} />
                    {respondMutation.isPending ? "Отправляем…" : "Согласовать"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 rounded-xl"
                    onClick={() => submit("CHANGES_REQUESTED")}
                    disabled={respondMutation.isPending}
                  >
                    <MessageSquareText data-icon="inline-start" size={16} />
                    Попросить изменения
                  </Button>
                </div>
                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  Ответ сохранится в проекте. После отправки ссылка станет
                  недействительной.
                </p>
              </>
            )}
            {submittedDecision && (
              <div className="grid justify-items-center gap-3 py-6 text-center">
                <span
                  className={`grid size-12 place-items-center rounded-full ${submittedDecision === "APPROVED" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}
                >
                  {submittedDecision === "APPROVED" ? (
                    <Check size={23} />
                  ) : (
                    <X size={23} />
                  )}
                </span>
                <h2 className="text-lg font-semibold">
                  {submittedDecision === "APPROVED"
                    ? "Согласование принято"
                    : "Запрос на изменения отправлен"}
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  Спасибо! Ваш ответ сохранён. Эту ссылку повторно использовать
                  нельзя.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
        <p className="text-center text-xs text-muted-foreground">
          Ссылка предназначена только для этого согласования. Не пересылайте её
          посторонним.
        </p>
      </div>
    </main>
  )
}

export const Route = createFileRoute("/approval")({ component: ApprovalPage })
