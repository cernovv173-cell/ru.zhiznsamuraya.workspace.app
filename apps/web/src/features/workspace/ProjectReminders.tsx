import { Link } from "@tanstack/react-router"
import { ArrowRight, CalendarClock } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber"
import {
  formatDate,
  formatDateTime,
  type WorkspaceProject,
} from "@/features/workspace/workspace.api"

type Reminder = {
  id: string
  projectId: string
  projectTitle: string
  clientName: string
  kind: string
  title: string
  detail: string
  date: string | null
  sortAt: number | null
  badge: string
  badgeDays?: number
  variant: "default" | "secondary" | "destructive" | "outline"
}

const dayDifference = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const today = new Date()
  const dateKey = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  const todayKey = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  )
  return Math.round((dateKey - todayKey) / 86_400_000)
}

const dateBadge = (value: string | null) => {
  if (!value) return { badge: "Без срока", variant: "outline" as const }
  const days = dayDifference(value)
  if (days === null)
    return { badge: "Проверить дату", variant: "outline" as const }
  if (days < 0) return { badge: "Просрочено", variant: "destructive" as const }
  if (days === 0) return { badge: "Сегодня", variant: "secondary" as const }
  if (days <= 7)
    return { badge: "", badgeDays: days, variant: "outline" as const }
  return { badge: "Скоро", variant: "outline" as const }
}

const isWithinReminderWindow = (value: string) => {
  const days = dayDifference(value)
  return days !== null && days <= 30
}

const makeReminder = (
  project: WorkspaceProject,
  values: Omit<Reminder, "projectId" | "projectTitle" | "clientName">
): Reminder => ({
  ...values,
  projectId: project.id,
  projectTitle: project.title,
  clientName: project.clientName,
})

const collectReminders = (projects: WorkspaceProject[]) => {
  const reminders: Reminder[] = []

  for (const project of projects) {
    for (const task of project.tasks) {
      if (task.status === "DONE") continue
      const waitingOnClient = task.status === "WAITING_CLIENT"
      if (!task.dueAt && !waitingOnClient) continue
      if (task.dueAt && !isWithinReminderWindow(task.dueAt)) continue
      const badge = task.dueAt
        ? dateBadge(task.dueAt)
        : { badge: "Ждём клиента", variant: "outline" as const }
      reminders.push(
        makeReminder(project, {
          id: `task-${task.id}`,
          kind: "Задача",
          title: task.title,
          detail: waitingOnClient ? "Нужен ответ клиента" : "Задача проекта",
          date: task.dueAt,
          sortAt: task.dueAt ? Date.parse(task.dueAt) : null,
          ...badge,
        })
      )
    }

    for (const approval of project.approvals) {
      if (approval.status !== "WAITING") continue
      reminders.push(
        makeReminder(project, {
          id: `approval-${approval.id}`,
          kind: "Согласование",
          title: approval.title,
          detail: approval.sentAt
            ? `Ожидаем ответ · отправлено ${formatDateTime(approval.sentAt)}`
            : "Ожидаем ответ клиента",
          date: null,
          sortAt: approval.sentAt ? Date.parse(approval.sentAt) : null,
          badge: "Ждём ответа",
          variant: "outline",
        })
      )
    }

    for (const material of project.materials) {
      if (material.status !== "WAITING") continue
      if (material.dueAt && !isWithinReminderWindow(material.dueAt)) continue
      const badge = material.dueAt
        ? dateBadge(material.dueAt)
        : { badge: "Ждём материал", variant: "outline" as const }
      reminders.push(
        makeReminder(project, {
          id: `material-${material.id}`,
          kind: "Материал",
          title: material.title,
          detail: material.dueAt
            ? "Запросите у клиента до указанной даты"
            : `Ожидаем от клиента · запрос ${formatDate(material.requestedAt)}`,
          date: material.dueAt,
          sortAt: material.dueAt
            ? Date.parse(material.dueAt)
            : Date.parse(material.requestedAt),
          ...badge,
        })
      )
    }

    for (const renewal of project.renewals) {
      if (!isWithinReminderWindow(renewal.renewalAt)) continue
      reminders.push(
        makeReminder(project, {
          id: `renewal-${renewal.id}`,
          kind: "Продление",
          title: renewal.title,
          detail: renewal.provider || "Домен, хостинг или SSL",
          date: renewal.renewalAt,
          sortAt: Date.parse(renewal.renewalAt),
          ...dateBadge(renewal.renewalAt),
        })
      )
    }
  }

  return reminders
    .sort((left, right) => {
      const leftDate = left.sortAt ?? Number.MAX_SAFE_INTEGER
      const rightDate = right.sortAt ?? Number.MAX_SAFE_INTEGER
      return leftDate - rightDate || left.title.localeCompare(right.title, "ru")
    })
    .slice(0, 8)
}

export const ProjectReminders = ({
  projects,
}: {
  projects: WorkspaceProject[]
}) => {
  const reminders = collectReminders(projects)

  return (
    <Card className="workspace-panel mt-4">
      <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
        <div>
          <p className="eyebrow">СРОКИ И ОЖИДАНИЯ</p>
          <CardTitle className="mt-1 text-lg">Что требует внимания</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Просроченные и ближайшие задачи, ответы клиента и продления.
          </p>
        </div>
        <Button asChild variant="ghost" size="sm" className="rounded-lg">
          <Link to="/projects">
            Все проекты
            <ArrowRight data-icon="inline-end" size={15} />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {reminders.length === 0 ? (
          <div className="px-5 py-7 text-center">
            <p className="text-sm font-semibold">Пока всё спокойно</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Добавьте задачи, материалы, согласования или даты продления в
              карточках проектов — сроки появятся здесь.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {reminders.map((reminder) => (
              <li key={reminder.id}>
                <Link
                  to="/projects/$projectId"
                  params={{ projectId: reminder.projectId }}
                  className="workspace-list-row rounded-none transition-colors outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  aria-label={`${reminder.kind}: ${reminder.title}, проект ${reminder.projectTitle}`}
                >
                  <span className="list-marker list-marker-red">
                    <CalendarClock size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold">
                        {reminder.title}
                      </span>
                      <Badge variant={reminder.variant}>
                        {reminder.badgeDays !== undefined ? (
                          <>
                            Через <AnimatedNumber value={reminder.badgeDays} />{" "}
                            дн.
                          </>
                        ) : (
                          reminder.badge
                        )}
                      </Badge>
                      <Badge variant="secondary">{reminder.kind}</Badge>
                    </span>
                    <span className="mt-1 block truncate text-sm text-muted-foreground">
                      {reminder.projectTitle} · {reminder.clientName} ·{" "}
                      {reminder.detail}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted-foreground">
                    {reminder.date
                      ? formatDate(reminder.date)
                      : "Открыть проект"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
