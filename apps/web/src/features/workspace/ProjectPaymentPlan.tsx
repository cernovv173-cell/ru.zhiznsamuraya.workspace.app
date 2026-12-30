import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import {
  Banknote,
  CalendarClock,
  CirclePlus,
  Pencil,
  Trash2,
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { AnimatedMoney } from "@/features/workspace/AnimatedNumber"
import { PaymentPdfAttachments } from "@/features/workspace/PaymentPdfAttachments"
import {
  createPaymentStage,
  deletePaymentStage,
  formatDate,
  fromDateInputValue,
  receivePaymentStage,
  rublesToKopecks,
  toDateInputValue,
  updatePaymentStage,
  type ProjectPaymentStageInput,
  type WorkspaceProjectPaymentStage,
} from "@/features/workspace/workspace.api"
import { ResourceFormActions } from "@/features/workspace/ProjectResourceSection"

const todayInput = () => toDateInputValue(new Date().toISOString())

type Draft = { title: string; amount: string; dueDate: string }
const blankDraft = (): Draft => ({
  title: "",
  amount: "",
  dueDate: todayInput(),
})
const draftFromStage = (stage: WorkspaceProjectPaymentStage): Draft => {
  const amount = BigInt(stage.amountKopecks)
  return {
    title: stage.title,
    amount: `${amount / 100n}.${(amount % 100n).toString().padStart(2, "0")}`,
    dueDate: toDateInputValue(stage.dueAt),
  }
}

const toInput = (draft: Draft): ProjectPaymentStageInput => {
  const amountKopecks = rublesToKopecks(draft.amount)
  const dueAt = fromDateInputValue(draft.dueDate)
  if (!draft.title.trim()) throw new Error("Укажите название этапа.")
  if (!amountKopecks) throw new Error("Проверьте сумму этапа.")
  if (!dueAt) throw new Error("Укажите дату оплаты.")
  return { title: draft.title.trim(), amountKopecks, dueAt }
}

const isOverdue = (value: string) => {
  const due = new Date(value)
  const today = new Date()
  due.setHours(0, 0, 0, 0)
  today.setHours(0, 0, 0, 0)
  return due < today
}

export const ProjectPaymentPlan = ({
  projectId,
  stages,
}: {
  projectId: string
  stages: WorkspaceProjectPaymentStage[]
}) => {
  const queryClient = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(blankDraft)
  const [stageToDelete, setStageToDelete] =
    useState<WorkspaceProjectPaymentStage | null>(null)

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["workspace"] })
  const saveMutation = useMutation({
    mutationFn: async (input: { stageId: string | null; draft: Draft }) => {
      const parsed = toInput(input.draft)
      return input.stageId
        ? updatePaymentStage(projectId, input.stageId, parsed)
        : createPaymentStage(projectId, parsed)
    },
    onSuccess: async () => {
      await refresh()
      setShowForm(false)
      setEditingId(null)
      setDraft(blankDraft())
      toast.success("План оплаты сохранён.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить этап."
      ),
  })
  const receiveMutation = useMutation({
    mutationFn: (stageId: string) =>
      receivePaymentStage(projectId, stageId, new Date().toISOString()),
    onSuccess: async () => {
      await refresh()
      toast.success("Оплата записана в фактические поступления.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось отметить оплату."
      ),
  })
  const deleteMutation = useMutation({
    mutationFn: (stageId: string) => deletePaymentStage(projectId, stageId),
    onSuccess: async () => {
      await refresh()
      setStageToDelete(null)
      toast.success("Этап удалён из плана.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось удалить этап."
      ),
  })

  const openNewForm = () => {
    setEditingId(null)
    setDraft(blankDraft())
    setShowForm(true)
  }
  const openEditForm = (stage: WorkspaceProjectPaymentStage) => {
    setEditingId(stage.id)
    setDraft(draftFromStage(stage))
    setShowForm(true)
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    saveMutation.mutate({ stageId: editingId, draft })
  }
  const cancelForm = () => {
    setShowForm(false)
    setEditingId(null)
    setDraft(blankDraft())
  }
  const unpaid = stages.filter((stage) => !stage.paymentId)
  const pendingTotal = unpaid.reduce(
    (sum, stage) => sum + BigInt(stage.amountKopecks),
    0n
  )
  const overdueCount = unpaid.filter((stage) => isOverdue(stage.dueAt)).length

  return (
    <Card className="workspace-panel">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 sm:px-5">
        <div className="min-w-0">
          <p className="eyebrow">ПЛАН ПЛАТЕЖЕЙ</p>
          <h2 className="mt-1 text-lg font-semibold">Оплата по этапам</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            План и фактически полученные деньги разделены. Отметка этапа как
            полученного создаёт обычную запись о поступлении.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="rounded-lg"
          onClick={openNewForm}
          disabled={saveMutation.isPending || deleteMutation.isPending}
        >
          <CirclePlus data-icon="inline-start" size={15} />
          Добавить этап
        </Button>
      </div>
      <CardContent className="grid gap-3 p-4 pt-4 sm:p-5 sm:pt-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-muted/40 px-3 py-2 text-sm">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Banknote size={15} aria-hidden="true" /> К получению по плану:
          </span>
          <strong>
            <AnimatedMoney amount={pendingTotal} />
          </strong>
          <span className="text-xs text-muted-foreground">
            {overdueCount
              ? `Просрочено этапов: ${overdueCount}`
              : "Просроченных этапов нет"}
          </span>
        </div>

        {showForm && (
          <form
            className="grid gap-3 rounded-xl border border-primary/15 bg-primary/5 p-3"
            onSubmit={submit}
          >
            <FieldGroup className="grid gap-3 sm:grid-cols-3">
              <Field className="sm:col-span-3">
                <FieldLabel htmlFor={`payment-stage-title-${projectId}`}>
                  Название этапа *
                </FieldLabel>
                <Input
                  id={`payment-stage-title-${projectId}`}
                  required
                  maxLength={160}
                  value={draft.title}
                  onChange={(event) =>
                    setDraft({ ...draft, title: event.target.value })
                  }
                  placeholder="Например: аванс перед началом работ"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`payment-stage-amount-${projectId}`}>
                  Сумма, ₽ *
                </FieldLabel>
                <Input
                  id={`payment-stage-amount-${projectId}`}
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  value={draft.amount}
                  onChange={(event) =>
                    setDraft({ ...draft, amount: event.target.value })
                  }
                  placeholder="0,00"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`payment-stage-date-${projectId}`}>
                  Дата оплаты *
                </FieldLabel>
                <Input
                  id={`payment-stage-date-${projectId}`}
                  required
                  type="date"
                  value={draft.dueDate}
                  onChange={(event) =>
                    setDraft({ ...draft, dueDate: event.target.value })
                  }
                />
              </Field>
            </FieldGroup>
            <ResourceFormActions
              isPending={saveMutation.isPending}
              isEditing={Boolean(editingId)}
              onCancel={cancelForm}
            />
          </form>
        )}

        {stages.length === 0 && !showForm ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
            Этапов пока нет. Добавьте даты и суммы будущих оплат — они не будут
            смешиваться с фактическими поступлениями.
          </p>
        ) : (
          <ul className="grid gap-2">
            {stages
              .filter((stage) => !(showForm && editingId === stage.id))
              .map((stage) => {
                const paid = Boolean(stage.paymentId)
                const overdue = !paid && isOverdue(stage.dueAt)
                return (
                  <li
                    key={stage.id}
                    className="rounded-xl border border-border/70 bg-muted/20 p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{stage.title}</h3>
                          <Badge
                            variant={
                              paid
                                ? "secondary"
                                : overdue
                                  ? "destructive"
                                  : "outline"
                            }
                          >
                            {paid
                              ? "Получено"
                              : overdue
                                ? "Просрочено"
                                : "Запланировано"}
                          </Badge>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            <CalendarClock size={14} aria-hidden="true" />
                            {formatDate(stage.dueAt)}
                          </span>
                          <strong className="text-foreground">
                            <AnimatedMoney amount={stage.amountKopecks} />
                          </strong>
                        </p>
                        {stage.payment && (
                          <>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Поступление записано{" "}
                              {formatDate(stage.payment.paidAt)}
                            </p>
                            <PaymentPdfAttachments
                              key={stage.payment.id}
                              projectId={projectId}
                              paymentId={stage.payment.id}
                              files={stage.payment.files}
                            />
                          </>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {!paid && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="rounded-lg"
                              onClick={() => receiveMutation.mutate(stage.id)}
                              disabled={receiveMutation.isPending}
                            >
                              Отметить полученной
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              className="rounded-lg"
                              aria-label={`Изменить этап «${stage.title}»`}
                              onClick={() => openEditForm(stage)}
                              disabled={saveMutation.isPending}
                            >
                              <Pencil size={14} />
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              className="rounded-lg text-muted-foreground hover:text-destructive"
                              aria-label={`Удалить этап «${stage.title}»`}
                              onClick={() => setStageToDelete(stage)}
                              disabled={deleteMutation.isPending}
                            >
                              <Trash2 size={14} />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
          </ul>
        )}
      </CardContent>
      <AlertDialog
        open={stageToDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setStageToDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить этап из плана?</AlertDialogTitle>
            <AlertDialogDescription>
              «{stageToDelete?.title}» будет удалён. Фактические оплаты этим не
              затрагиваются.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Оставить
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={(event) => {
                event.preventDefault()
                if (stageToDelete) deleteMutation.mutate(stageToDelete.id)
              }}
            >
              {deleteMutation.isPending ? "Удаляем…" : "Удалить этап"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
