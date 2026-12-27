import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  BriefcaseBusiness,
  CalendarDays,
  CheckSquare2,
  Clock3,
  FileCheck2,
  PackageCheck,
  PhoneCall,
  RotateCcw,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import {
  formatDate,
  formatMoney,
  getWorkspace,
  type WorkspaceData,
} from "@/features/workspace/workspace.api"
import { pluralizeRu } from "@/lib/russianPlural"

type EventKind =
  | "contact"
  | "action"
  | "deadline"
  | "task"
  | "approval"
  | "material"
  | "renewal"
  | "payment"
type PlanEvent = {
  id: string
  kind: EventKind
  date: string
  title: string
  detail: string
  projectId?: string
  clientId?: string
  overdue?: boolean
}
type AttentionItem = {
  id: string
  kind: EventKind
  title: string
  detail: string
  projectId?: string
  clientId?: string
}

const kindLabels: Record<EventKind, string> = {
  contact: "Связаться",
  action: "Следующий шаг",
  deadline: "Срок проекта",
  task: "Задача",
  approval: "Согласование",
  material: "Материалы",
  renewal: "Продление",
  payment: "План оплаты",
}
const kindIcons = {
  contact: PhoneCall,
  action: BriefcaseBusiness,
  deadline: CalendarDays,
  task: CheckSquare2,
  approval: FileCheck2,
  material: PackageCheck,
  renewal: RotateCcw,
  payment: Banknote,
} as const

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
const dateFromKey = (value: string) => {
  const [year, month, day] = value.split("-").map(Number)
  return new Date(year ?? 2000, (month ?? 1) - 1, day ?? 1)
}
const validWeek = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value))
    return false
  const date = dateFromKey(value)
  return dateKey(date) === value
}
const mondayOf = (date: Date) => {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return monday
}
const dateLabel = (date: Date) =>
  new Intl.DateTimeFormat("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date)
const localDate = (value: string | null | undefined) => {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? null
    : new Date(date.getFullYear(), date.getMonth(), date.getDate())
}
const dateLabelFor = (value: string) => formatDate(value)

const buildPlan = (workspace: WorkspaceData, todayKey: string) => {
  const events: PlanEvent[] = []
  const attention: AttentionItem[] = []
  const addDated = (input: Omit<PlanEvent, "overdue">) => {
    const date = localDate(input.date)
    if (!date) return
    events.push({ ...input, overdue: dateKey(date) < todayKey })
  }
  const addAttention = (item: AttentionItem) => attention.push(item)

  for (const client of workspace.clients) {
    if (client.status === "ARCHIVED") continue
    if (client.nextContactAt) {
      addDated({
        id: `contact-${client.id}`,
        kind: "contact",
        date: client.nextContactAt,
        title: client.nextContactAction || `Связаться: ${client.name}`,
        detail: client.company || client.name,
        clientId: client.id,
      })
    } else if (client.nextContactAction.trim()) {
      addAttention({
        id: `contact-${client.id}`,
        kind: "contact",
        title: client.nextContactAction,
        detail: `${client.company || client.name} · дата не назначена`,
        clientId: client.id,
      })
    }
  }

  for (const project of workspace.projects) {
    const active = project.status !== "COMPLETED"
    if (active && project.nextAction.trim()) {
      if (project.nextActionAt) {
        addDated({
          id: `action-${project.id}`,
          kind: "action",
          date: project.nextActionAt,
          title: project.nextAction,
          detail: project.title,
          projectId: project.id,
        })
      } else {
        addAttention({
          id: `action-${project.id}`,
          kind: "action",
          title: project.nextAction,
          detail: `${project.title} · дата не назначена`,
          projectId: project.id,
        })
      }
    }
    if (active && project.deadlineAt) {
      addDated({
        id: `deadline-${project.id}`,
        kind: "deadline",
        date: project.deadlineAt,
        title: "Завершить проект",
        detail: project.title,
        projectId: project.id,
      })
    }
    for (const task of project.tasks) {
      if (task.status === "DONE") continue
      if (task.dueAt) {
        addDated({
          id: `task-${task.id}`,
          kind: "task",
          date: task.dueAt,
          title: task.title,
          detail: `${project.title} · ${task.status === "WAITING_CLIENT" ? "ожидает клиента" : task.status === "IN_PROGRESS" ? "в работе" : "к выполнению"}`,
          projectId: project.id,
        })
      } else {
        addAttention({
          id: `task-${task.id}`,
          kind: "task",
          title: task.title,
          detail: `${project.title} · без срока · ${task.status === "WAITING_CLIENT" ? "ожидает клиента" : task.status === "IN_PROGRESS" ? "в работе" : "к выполнению"}`,
          projectId: project.id,
        })
      }
    }
    for (const approval of project.approvals) {
      if (approval.status !== "WAITING") continue
      addAttention({
        id: `approval-${approval.id}`,
        kind: "approval",
        title: approval.title,
        detail: `${project.title} · ожидается ответ`,
        projectId: project.id,
      })
    }
    for (const material of project.materials) {
      if (material.status !== "WAITING") continue
      if (material.dueAt) {
        addDated({
          id: `material-${material.id}`,
          kind: "material",
          date: material.dueAt,
          title: material.title,
          detail: `${project.title} · ожидаются материалы`,
          projectId: project.id,
        })
      } else {
        addAttention({
          id: `material-${material.id}`,
          kind: "material",
          title: material.title,
          detail: `${project.title} · срок не назначен`,
          projectId: project.id,
        })
      }
    }
    for (const renewal of project.renewals) {
      addDated({
        id: `renewal-${renewal.id}`,
        kind: "renewal",
        date: renewal.renewalAt,
        title: renewal.title,
        detail: `${project.title}${renewal.provider ? ` · ${renewal.provider}` : ""}`,
        projectId: project.id,
      })
    }
    for (const stage of project.paymentStages) {
      if (stage.paymentId) continue
      addDated({
        id: `payment-${stage.id}`,
        kind: "payment",
        date: stage.dueAt,
        title: stage.title,
        detail: `${project.title} · ${formatMoney(stage.amountKopecks)}`,
        projectId: project.id,
      })
    }
  }

  return {
    events: events.sort(
      (left, right) => Date.parse(left.date) - Date.parse(right.date)
    ),
    attention,
  }
}

const EventCard = ({ event }: { event: PlanEvent | AttentionItem }) => {
  const Icon = kindIcons[event.kind]
  const content = (
    <div className="flex min-w-0 items-start gap-2.5 rounded-xl border border-border/70 bg-card/80 p-3 transition-colors hover:bg-muted/40">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        <Icon size={16} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium">{event.title}</span>
          <Badge
            variant={
              "overdue" in event && event.overdue ? "destructive" : "secondary"
            }
          >
            {"overdue" in event && event.overdue
              ? "Просрочено"
              : kindLabels[event.kind]}
          </Badge>
        </span>
        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
          {"date" in event ? `${dateLabelFor(event.date)} · ` : ""}
          {event.detail}
        </span>
      </span>
    </div>
  )

  return event.projectId ? (
    <Link
      to="/projects/$projectId"
      params={{ projectId: event.projectId }}
      className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {content}
    </Link>
  ) : (
    <Link
      to="/clients"
      className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {content}
    </Link>
  )
}

const WeekPage = () => {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/week" })
  const query = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })
  const selectedDate = validWeek(search.week)
    ? dateFromKey(search.week)
    : new Date()
  const start = mondayOf(selectedDate)
  const startKey = dateKey(start)
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start)
    day.setDate(start.getDate() + index)
    return day
  })
  const endKey = dateKey(days[6] ?? start)
  const currentMonday = mondayOf(new Date())
  const currentWeek = dateKey(currentMonday) === startKey
  const rangeLabel = `${dateLabel(start)} — ${dateLabel(days[6] ?? start)}`

  const moveWeek = (offset: number) => {
    const next = new Date(start)
    next.setDate(start.getDate() + offset * 7)
    void navigate({
      search: (previous) => ({ ...previous, week: dateKey(next) }),
    })
  }
  const goToCurrentWeek = () =>
    void navigate({
      search: (previous) => ({ ...previous, week: dateKey(currentMonday) }),
    })

  if (query.isPending)
    return (
      <WorkspaceLayout
        title="План на неделю"
        description="Дела, сроки и ожидающие решения — собраны по дням."
      >
        <LoadingState label="Собираем план недели…" />
      </WorkspaceLayout>
    )
  if (query.isError || !query.data)
    return (
      <WorkspaceLayout title="План на неделю">
        <ErrorState onRetry={() => void query.refetch()} />
      </WorkspaceLayout>
    )

  const todayKey = dateKey(new Date())
  const { events, attention } = buildPlan(query.data, todayKey)
  const weekEvents = events.filter((event) => {
    const key = dateKey(localDate(event.date) ?? new Date(event.date))
    return key >= startKey && key <= endKey
  })
  const overdueEvents = currentWeek
    ? events.filter((event) => {
        const key = dateKey(localDate(event.date) ?? new Date(event.date))
        return event.overdue && key < todayKey && key < startKey
      })
    : []
  const weekdayFormatter = new Intl.DateTimeFormat("ru-RU", { weekday: "long" })

  return (
    <WorkspaceLayout
      title="План на неделю"
      description="Задачи, контакты, сроки, материалы и оплаты — в одном обзоре."
      action={
        <Button asChild variant="outline" className="rounded-xl">
          <Link to="/projects">
            <BriefcaseBusiness data-icon="inline-start" size={15} />
            Все проекты
          </Link>
        </Button>
      }
    >
      <Card className="workspace-panel">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="rounded-lg"
              aria-label="Предыдущая неделя"
              onClick={() => moveWeek(-1)}
            >
              <ArrowLeft size={16} />
            </Button>
            <div className="min-w-0 text-center sm:text-left">
              <p className="eyebrow">НЕДЕЛЯ</p>
              <h2 className="mt-0.5 font-semibold capitalize">{rangeLabel}</h2>
            </div>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="rounded-lg"
              aria-label="Следующая неделя"
              onClick={() => moveWeek(1)}
            >
              <ArrowRight size={16} />
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="rounded-lg"
            onClick={goToCurrentWeek}
            disabled={currentWeek}
          >
            <CalendarDays data-icon="inline-start" size={15} />
            Эта неделя
          </Button>
        </CardContent>
      </Card>

      <section
        className="grid gap-3 lg:grid-cols-2"
        aria-label="Дела по дням недели"
      >
        {days.map((day) => {
          const key = dateKey(day)
          const dayEvents = weekEvents.filter(
            (event) =>
              dateKey(localDate(event.date) ?? new Date(event.date)) === key
          )
          const isToday = key === todayKey
          return (
            <Card
              key={key}
              className={`workspace-panel ${isToday ? "ring-1 ring-primary/30" : ""}`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
                <div>
                  <p className="eyebrow">{weekdayFormatter.format(day)}</p>
                  <h3 className="mt-0.5 font-semibold">{dateLabel(day)}</h3>
                </div>
                <Badge variant={isToday ? "default" : "secondary"}>
                  {isToday
                    ? "Сегодня"
                    : `${dayEvents.length} ${pluralizeRu(dayEvents.length, ["дело", "дела", "дел"])}`}
                </Badge>
              </div>
              <CardContent className="grid gap-2 p-3">
                {dayEvents.length ? (
                  dayEvents.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))
                ) : (
                  <p className="px-2 py-3 text-center text-sm text-muted-foreground">
                    На этот день пока ничего не запланировано.
                  </p>
                )}
              </CardContent>
            </Card>
          )
        })}
      </section>

      {overdueEvents.length > 0 && (
        <section className="grid gap-3" aria-label="Просроченные дела">
          <div>
            <p className="eyebrow">НУЖНО ВЕРНУТЬСЯ</p>
            <h2 className="mt-1 text-lg font-semibold">Просроченные дела</h2>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {overdueEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      )}

      {attention.length > 0 && (
        <section
          className="grid gap-3"
          aria-label="Ожидающие решения без срока"
        >
          <div className="flex items-center gap-2">
            <Clock3 size={17} className="text-primary" aria-hidden="true" />
            <div>
              <p className="eyebrow">БЕЗ ДАТЫ</p>
              <h2 className="mt-1 text-lg font-semibold">
                Нужно назначить срок или получить ответ
              </h2>
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {attention.map((item) => (
              <EventCard key={item.id} event={item} />
            ))}
          </div>
        </section>
      )}

      {weekEvents.length === 0 &&
        overdueEvents.length === 0 &&
        attention.length === 0 && (
          <EmptyState
            title="Неделя свободна"
            description="Когда появятся сроки задач, контактов, продлений или оплат, они будут собраны здесь."
            action={
              <Button asChild variant="outline" className="mt-4 rounded-xl">
                <Link to="/projects">Открыть проекты</Link>
              </Button>
            }
          />
        )}

      {!currentWeek && (
        <p className="text-center text-xs text-muted-foreground">
          В этой неделе запланировано {weekEvents.length}{" "}
          {weekEvents.length === 1 ? "событие" : "событий"}.
        </p>
      )}
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/week")({
  validateSearch: (search: Record<string, unknown>) => ({
    week: validWeek(search.week) ? search.week : undefined,
  }),
  component: WeekPage,
})
