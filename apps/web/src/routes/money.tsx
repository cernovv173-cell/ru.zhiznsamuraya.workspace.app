import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CirclePlus,
  Receipt,
  WalletCards,
} from "lucide-react"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
} from "@/features/workspace/WorkspaceUI"
import { AnimatedMoney } from "@/features/workspace/AnimatedNumber"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import {
  createExpense,
  createPayment,
  formatDate,
  fromDateTimeLocalValue,
  getProjectBalanceKopecks,
  getWorkspace,
  rublesToKopecks,
  toDateInputValue,
  toDateTimeLocalValue,
  type NewExpense,
  type NewPayment,
} from "@/features/workspace/workspace.api"
import { pluralizeRu } from "@/lib/russianPlural"

const dateTimeNow = () => toDateTimeLocalValue(new Date().toISOString())

const MovementForm = ({ onDone }: { onDone: () => void }) => {
  const queryClient = useQueryClient()
  const workspace = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })
  const projects = workspace.data?.projects ?? []
  const [projectId, setProjectId] = useState("")
  const [movement, setMovement] = useState<"PAYMENT" | "EXPENSE">("PAYMENT")
  const [kind, setKind] = useState<NewPayment["kind"]>("PARTIAL")
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")
  const [happenedAt, setHappenedAt] = useState(dateTimeNow)
  const mutation = useMutation({
    mutationFn: async () => {
      const amountKopecks = rublesToKopecks(amount)
      if (!amountKopecks) throw new Error("Укажите сумму больше нуля.")
      const selectedProject = projectId || projects[0]?.id
      if (!selectedProject) throw new Error("Сначала создайте проект.")
      const date = fromDateTimeLocalValue(happenedAt)
      if (!date) throw new Error("Укажите дату операции.")
      if (movement === "PAYMENT") {
        return createPayment(selectedProject, {
          amountKopecks,
          kind,
          paidAt: date,
          note: note.trim(),
        })
      }
      if (!note.trim()) throw new Error("Напишите, на что потратили деньги.")
      return createExpense(selectedProject, {
        amountKopecks,
        title: note.trim(),
        spentAt: date,
      } satisfies NewExpense)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setAmount("")
      setNote("")
      setHappenedAt(dateTimeNow())
      onDone()
      toast.success(
        movement === "PAYMENT" ? "Оплата записана." : "Расход записан."
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось сохранить операцию."
      ),
  })

  if (workspace.isPending)
    return (
      <Card className="workspace-panel">
        <CardContent className="p-5">
          <LoadingState label="Загружаем проекты…" />
        </CardContent>
      </Card>
    )
  if (projects.length === 0) {
    return (
      <Card className="workspace-panel">
        <CardContent className="p-5">
          <EmptyState
            title="Сначала нужен проект"
            description="Поступления и расходы привязываются к заказу, чтобы баланс всегда сходился."
            action={
              <Button asChild className="mt-4 rounded-xl">
                <Link to="/projects">
                  <CirclePlus data-icon="inline-start" size={16} />
                  Создать проект
                </Link>
              </Button>
            }
          />
        </CardContent>
      </Card>
    )
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    mutation.mutate()
  }

  return (
    <Card className="workspace-panel">
      <CardContent className="p-5 sm:p-6">
        <div className="mb-5">
          <p className="eyebrow">НОВАЯ ОПЕРАЦИЯ</p>
          <h2 className="mt-1 text-lg font-semibold">
            Записать движение денег
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Операция сразу появится в денежном календаре проекта.
          </p>
        </div>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <div className="grid gap-2">
            <Label htmlFor="movement-type">Тип операции</Label>
            <select
              id="movement-type"
              className="form-select"
              value={movement}
              onChange={(event) =>
                setMovement(event.target.value as "PAYMENT" | "EXPENSE")
              }
            >
              <option value="PAYMENT">Поступление</option>
              <option value="EXPENSE">Расход</option>
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="movement-project">Проект</Label>
            <select
              id="movement-project"
              className="form-select"
              required
              value={projectId || projects[0]?.id || ""}
              onChange={(event) => setProjectId(event.target.value)}
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title} · {project.clientName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="movement-amount">Сумма, ₽</Label>
            <Input
              id="movement-amount"
              required
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0,00"
            />
          </div>
          {movement === "PAYMENT" && (
            <div className="grid gap-2">
              <Label htmlFor="movement-kind">Вид оплаты</Label>
              <select
                id="movement-kind"
                className="form-select"
                value={kind}
                onChange={(event) =>
                  setKind(event.target.value as NewPayment["kind"])
                }
              >
                <option value="ADVANCE">Аванс</option>
                <option value="PARTIAL">Частичная оплата</option>
                <option value="FINAL">Полный расчёт</option>
              </select>
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="movement-date">Дата и время</Label>
            <Input
              id="movement-date"
              type="datetime-local"
              required
              value={happenedAt}
              onChange={(event) => setHappenedAt(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="movement-note">
              {movement === "PAYMENT" ? "Примечание" : "На что потратили"}
              {movement === "EXPENSE" && " *"}
            </Label>
            <Input
              id="movement-note"
              maxLength={500}
              required={movement === "EXPENSE"}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                movement === "PAYMENT"
                  ? "Например, по счёту № 12"
                  : "Например, домен или материалы"
              }
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button className="h-10 rounded-xl" disabled={mutation.isPending}>
              <CirclePlus data-icon="inline-start" size={16} />
              {mutation.isPending
                ? "Сохраняем…"
                : movement === "PAYMENT"
                  ? "Записать поступление"
                  : "Записать расход"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-10 rounded-xl"
              onClick={onDone}
            >
              Отмена
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

type CashEvent = {
  id: string
  projectTitle: string
  clientName: string
  date: string
  title: string
  amount: string
  type: "INCOME" | "EXPENSE"
}

const MoneyPage = () => {
  const query = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })
  const [showForm, setShowForm] = useState(false)
  const [eventType, setEventType] = useState("ALL")

  if (query.isPending)
    return (
      <WorkspaceLayout title="Деньги">
        <LoadingState label="Считаем поступления и расходы…" />
      </WorkspaceLayout>
    )
  if (query.isError || !query.data)
    return (
      <WorkspaceLayout title="Деньги">
        <ErrorState onRetry={() => void query.refetch()} />
      </WorkspaceLayout>
    )

  const { projects } = query.data
  const currentMonthDate = new Date()
  const monthKey = `${currentMonthDate.getFullYear()}-${String(currentMonthDate.getMonth() + 1).padStart(2, "0")}`
  const isCurrentMonth = (value: string) => {
    const date = new Date(value)
    return (
      Number.isFinite(date.getTime()) &&
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` ===
        monthKey
    )
  }
  const events = projects
    .flatMap((project) => [
      ...project.payments.map((payment): CashEvent => ({
        id: payment.id,
        projectTitle: project.title,
        clientName: project.clientName,
        date: payment.paidAt,
        title:
          payment.note ||
          (payment.kind === "ADVANCE"
            ? "Аванс"
            : payment.kind === "FINAL"
              ? "Полный расчёт"
              : "Оплата"),
        amount: payment.amountKopecks,
        type: "INCOME",
      })),
      ...project.expenses.map((expense): CashEvent => ({
        id: expense.id,
        projectTitle: project.title,
        clientName: project.clientName,
        date: expense.spentAt,
        title: expense.title,
        amount: expense.amountKopecks,
        type: "EXPENSE",
      })),
    ])
    .sort((left, right) => Date.parse(right.date) - Date.parse(left.date))
  const monthEvents = events.filter((event) => isCurrentMonth(event.date))
  const income = monthEvents
    .filter((event) => event.type === "INCOME")
    .reduce((sum, event) => sum + BigInt(event.amount), 0n)
  const expenses = monthEvents
    .filter((event) => event.type === "EXPENSE")
    .reduce((sum, event) => sum + BigInt(event.amount), 0n)
  const outstanding = projects
    .filter((project) => project.status !== "COMPLETED")
    .reduce((sum, project) => {
      const balance = getProjectBalanceKopecks(project)
      return sum + (balance > 0n ? balance : 0n)
    }, 0n)
  const todayStart = new Date(currentMonthDate)
  todayStart.setHours(0, 0, 0, 0)
  const plannedStages = projects.flatMap((project) =>
    project.paymentStages
      .filter((stage) => !stage.paymentId)
      .map((stage) => ({
        ...stage,
        projectTitle: project.title,
        projectId: project.id,
      }))
  )
  const overdueStages = plannedStages.filter((stage) => {
    const due = new Date(stage.dueAt)
    due.setHours(0, 0, 0, 0)
    return due < todayStart
  })
  const monthKeyFor = (value: string) => toDateInputValue(value).slice(0, 7)
  const forecastMonths = Array.from({ length: 6 }, (_, offset) => {
    const date = new Date(
      currentMonthDate.getFullYear(),
      currentMonthDate.getMonth() + offset,
      1
    )
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
    const stages = plannedStages.filter(
      (stage) => monthKeyFor(stage.dueAt) === key
    )
    return {
      key,
      label: new Intl.DateTimeFormat("ru-RU", {
        month: "short",
        year: "numeric",
      }).format(date),
      stages,
      total: stages.reduce(
        (sum, stage) => sum + BigInt(stage.amountKopecks),
        0n
      ),
    }
  })
  const forecastMonthKeys = new Set(forecastMonths.map((month) => month.key))
  const forecastTotal = forecastMonths.reduce(
    (sum, month) => sum + month.total,
    0n
  )
  const plannedRows = [
    ...new Map(
      [
        ...overdueStages,
        ...plannedStages.filter((stage) =>
          forecastMonthKeys.has(monthKeyFor(stage.dueAt))
        ),
      ].map((stage) => [stage.id, stage] as const)
    ).values(),
  ].sort((left, right) => Date.parse(left.dueAt) - Date.parse(right.dueAt))
  const visibleEvents = events
    .filter((event) => eventType === "ALL" || event.type === eventType)
    .slice(0, 30)
  const monthLabel = new Intl.DateTimeFormat("ru-RU", {
    month: "long",
    year: "numeric",
  }).format(currentMonthDate)

  return (
    <WorkspaceLayout
      title="Деньги"
      description="Фактические поступления, расходы и остатки по проектам."
      action={
        <Button
          className="rounded-xl"
          onClick={() => setShowForm((value) => !value)}
          aria-expanded={showForm}
        >
          <CirclePlus data-icon="inline-start" size={16} />
          {showForm ? "Свернуть" : "Новая операция"}
        </Button>
      }
    >
      {showForm && <MovementForm onDone={() => setShowForm(false)} />}
      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        aria-label="Сводка по деньгам"
      >
        <MetricCard
          label={`ПОСТУПЛЕНИЯ · ${monthLabel}`}
          value={<AnimatedMoney amount={income} />}
          detail="Фактически получено в этом месяце"
          icon={ArrowDownRight}
          tone="green"
        />
        <MetricCard
          label={`РАСХОДЫ · ${monthLabel}`}
          value={<AnimatedMoney amount={expenses} />}
          detail="Фактически потрачено в этом месяце"
          icon={ArrowUpRight}
          tone="red"
        />
        <MetricCard
          label="ОЖИДАЕТ ОПЛАТЫ"
          value={<AnimatedMoney amount={outstanding} />}
          detail="Остаток по незавершённым проектам"
          icon={WalletCards}
          tone="sand"
        />
      </section>

      <Card className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <p className="eyebrow">ПЛАН · ОТДЕЛЬНО ОТ ФАКТИЧЕСКИХ ОПЕРАЦИЙ</p>
            <h2 className="mt-1 text-lg font-semibold">Ожидаемые платежи</h2>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <p>
              <span className="block text-xs text-muted-foreground">
                План на 6 месяцев
              </span>
              <strong>
                <AnimatedMoney amount={forecastTotal} />
              </strong>
            </p>
            <p>
              <span className="block text-xs text-muted-foreground">
                Просрочено этапов
              </span>
              <strong>{overdueStages.length}</strong>
            </p>
          </div>
        </div>
        <div className="px-4 pb-4 sm:px-5">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Ожидаемые поступления по месяцам
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {forecastMonths.map((month) => (
              <div
                key={month.key}
                className="min-w-0 rounded-xl border border-border/70 bg-muted/20 p-3"
              >
                <p className="truncate text-xs font-medium text-muted-foreground capitalize">
                  {month.label}
                </p>
                <p className="mt-2 text-sm font-semibold">
                  <AnimatedMoney amount={month.total} />
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {pluralizeRu(month.stages.length, [
                    "этап",
                    "этапа",
                    "этапов",
                  ])}
                </p>
              </div>
            ))}
          </div>
        </div>
        <CardContent className="p-0">
          {plannedRows.length === 0 ? (
            <p className="px-5 py-6 text-center text-sm text-muted-foreground">
              Нет просроченных или запланированных на ближайшие 6 месяцев этапов
              оплаты.
            </p>
          ) : (
            <ul className="divide-y divide-border/70">
              {plannedRows.map((stage) => {
                const due = new Date(stage.dueAt)
                due.setHours(0, 0, 0, 0)
                const overdue = due < todayStart
                const thisMonth = monthKeyFor(stage.dueAt) === monthKey
                return (
                  <li key={stage.id} className="workspace-list-row">
                    <span className="list-marker">
                      <CalendarClock size={16} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{stage.title}</p>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {formatDate(stage.dueAt)} · {stage.projectTitle}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={overdue ? "destructive" : "secondary"}>
                        {overdue
                          ? "Просрочено"
                          : thisMonth
                            ? "В этом месяце"
                            : "Запланировано"}
                      </Badge>
                      <AnimatedMoney amount={stage.amountKopecks} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <p className="eyebrow">ИСТОРИЯ · ФАКТИЧЕСКИЕ ОПЕРАЦИИ</p>
            <h2 className="mt-1 text-lg font-semibold">Движение денег</h2>
          </div>
          <div
            className="flex items-center gap-2 rounded-xl bg-muted p-1"
            role="group"
            aria-label="Фильтр операций"
          >
            {[
              { value: "ALL", label: "Все" },
              { value: "INCOME", label: "Поступления" },
              { value: "EXPENSE", label: "Расходы" },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={eventType === item.value}
                className={`filter-chip ${eventType === item.value ? "filter-chip-active" : ""}`}
                onClick={() => setEventType(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <CardContent className="p-0">
          {visibleEvents.length === 0 ? (
            <EmptyState
              title="Операций пока нет"
              description="Запишите оплату или расход — суммы и даты останутся в истории."
              action={
                <Button
                  className="mt-4 rounded-xl"
                  onClick={() => setShowForm(true)}
                >
                  <CirclePlus data-icon="inline-start" size={16} />
                  Записать первую операцию
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-border/70">
              {visibleEvents.map((event) => {
                const isIncome = event.type === "INCOME"
                return (
                  <li
                    key={`${event.type}-${event.id}`}
                    className="workspace-list-row"
                  >
                    <span
                      className={`list-marker ${isIncome ? "list-marker-green" : "list-marker-red"}`}
                    >
                      {isIncome ? (
                        <Banknote size={16} aria-hidden="true" />
                      ) : (
                        <Receipt size={16} aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{event.title}</p>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {event.projectTitle} · {event.clientName} ·{" "}
                        {formatDate(event.date)}
                      </p>
                    </div>
                    <p
                      className={`shrink-0 font-semibold ${isIncome ? "text-emerald-700" : "text-rose-700"}`}
                    >
                      <AnimatedMoney
                        amount={event.amount}
                        prefix={isIncome ? "+" : "−"}
                      />
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/money")({ component: MoneyPage })
