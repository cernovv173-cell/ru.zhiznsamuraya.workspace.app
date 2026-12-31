import { useQuery } from "@tanstack/react-query"
import { Link, createFileRoute } from "@tanstack/react-router"
import {
  ArrowRight,
  Banknote,
  ChartNoAxesCombined,
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  PhoneCall,
  Plus,
  UsersRound,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
} from "@/features/workspace/WorkspaceUI"
import {
  AnimatedMoney,
  AnimatedNumber,
} from "@/features/workspace/AnimatedNumber"
import { ProjectReminders } from "@/features/workspace/ProjectReminders"
import { getDashboardSummary } from "@/features/workspace/dashboard-summary.api"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import {
  formatDate,
  formatDateTime,
  getClientFollowUpStatus,
  getProjectBalanceKopecks,
  getWorkspace,
  type WorkspaceProject,
} from "@/features/workspace/workspace.api"

const statusLabels: Record<WorkspaceProject["status"], string> = {
  ACCEPTED: "В работе",
  REVISION: "На доработке",
  COMPLETED: "Завершён",
}

const DashboardPage = () => {
  const query = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })
  const summaryQuery = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: getDashboardSummary,
    staleTime: 30_000,
  })

  if (query.isPending) {
    return (
      <WorkspaceLayout
        title="Сегодня"
        description="Ваши дела, проекты и движение денег — в одном месте."
      >
        <LoadingState />
      </WorkspaceLayout>
    )
  }

  if (query.isError || !query.data) {
    return (
      <WorkspaceLayout
        title="Сегодня"
        description="Ваши дела, проекты и движение денег — в одном месте."
      >
        <ErrorState onRetry={() => void query.refetch()} />
      </WorkspaceLayout>
    )
  }

  const { clients, projects } = query.data
  const activeProjects = projects.filter(
    (project) => project.status !== "COMPLETED"
  )
  const outstanding = activeProjects.reduce((sum, project) => {
    const balance = getProjectBalanceKopecks(project)
    return sum + (balance > 0n ? balance : 0n)
  }, 0n)
  const monthKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`
  const isCurrentMonth = (value: string) => {
    const date = new Date(value)
    return (
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` ===
      monthKey
    )
  }
  const monthIncome = projects
    .flatMap((project) => project.payments)
    .filter((payment) => isCurrentMonth(payment.paidAt))
    .reduce((sum, payment) => sum + BigInt(payment.amountKopecks), 0n)
  const upcoming = [...activeProjects]
    .sort((left, right) => {
      const leftDate = left.nextActionAt ?? left.deadlineAt
      const rightDate = right.nextActionAt ?? right.deadlineAt
      return (
        (leftDate ? Date.parse(leftDate) : Number.MAX_SAFE_INTEGER) -
        (rightDate ? Date.parse(rightDate) : Number.MAX_SAFE_INTEGER)
      )
    })
    .slice(0, 5)
  const recentPayments = projects
    .flatMap((project) =>
      project.payments.map((payment) => ({
        ...payment,
        projectTitle: project.title,
        clientName: project.clientName,
      }))
    )
    .sort((left, right) => Date.parse(right.paidAt) - Date.parse(left.paidAt))
    .slice(0, 4)
  const clientFollowUps = clients
    .filter((client) => client.nextContactAction || client.nextContactAt)
    .sort((left, right) => {
      const leftAt = left.nextContactAt
        ? Date.parse(left.nextContactAt)
        : Number.MAX_SAFE_INTEGER
      const rightAt = right.nextContactAt
        ? Date.parse(right.nextContactAt)
        : Number.MAX_SAFE_INTEGER
      return leftAt - rightAt
    })
    .slice(0, 5)

  return (
    <WorkspaceLayout
      title="Сегодня"
      description="Ваши дела, проекты и движение денег — в одном месте."
      action={
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="rounded-xl">
            <Link to="/week" search={{ week: undefined }}>
              <CalendarDays data-icon="inline-start" size={16} />
              План на неделю
            </Link>
          </Button>
          <Button asChild className="rounded-xl">
            <Link to="/projects">
              <Plus data-icon="inline-start" size={16} />
              Новый проект
            </Link>
          </Button>
        </div>
      }
    >
      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Сводка"
      >
        <Link className="metric-card-link" to="/projects">
          <MetricCard
            label="АКТИВНЫЕ ПРОЕКТЫ"
            value={<AnimatedNumber value={activeProjects.length} />}
            detail="В работе прямо сейчас"
            icon={BriefcaseBusiness}
            tone="red"
          />
        </Link>
        <Link className="metric-card-link" to="/clients">
          <MetricCard
            label="КЛИЕНТЫ"
            value={<AnimatedNumber value={clients.length} />}
            detail="В вашей базе контактов"
            icon={UsersRound}
            tone="sand"
          />
        </Link>
        <Link className="metric-card-link" to="/money">
          <MetricCard
            label="ОЖИДАЕТ ОПЛАТЫ"
            value={<AnimatedMoney amount={outstanding} />}
            detail="По незавершённым проектам"
            icon={Banknote}
            tone="green"
          />
        </Link>
        <Link className="metric-card-link" to="/money">
          <MetricCard
            label="ПОСТУПИЛО В ЭТОМ МЕСЯЦЕ"
            value={<AnimatedMoney amount={monthIncome} />}
            detail="Фактические оплаты"
            icon={CalendarClock}
            tone="blue"
          />
        </Link>
      </section>

      <Card className="workspace-panel">
        <CardHeader className="flex flex-row items-center gap-3 border-b border-border/70 px-5 py-4">
          <span className="list-marker list-marker-blue">
            <ChartNoAxesCombined size={17} aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">ТОЛЬКО СОХРАНЁННЫЕ ДАННЫЕ</p>
            <CardTitle className="mt-1 text-lg">Заявки и популярные услуги</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_2fr]">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">НОВЫЕ ЗАЯВКИ</p>
            <p className="mt-1 text-2xl font-bold">
              {summaryQuery.data ? <AnimatedNumber value={summaryQuery.data.leadCount} /> : summaryQuery.isPending ? "…" : "—"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Счётчик ведётся по карточкам со статусом «Новый».</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-muted-foreground">ЧАЩЕ ЗАПРАШИВАЮТ</p>
            {summaryQuery.data && summaryQuery.data.servicePopularity.length > 0 ? (
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {summaryQuery.data.servicePopularity.map((service) => (
                  <li key={service.title} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                    <span className="truncate">{service.title}</span>
                    <span className="shrink-0 font-semibold">{service.requests}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                {summaryQuery.isPending ? "Загружаем данные…" : summaryQuery.isError ? "Сводка временно недоступна." : "Заявок с выбранной услугой пока нет."}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <section className="dashboard-columns">
        <Card className="workspace-panel">
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
            <div>
              <p className="eyebrow">НА БЛИЖАЙШЕЕ ВРЕМЯ</p>
              <CardTitle className="mt-1 text-lg">Следующие шаги</CardTitle>
            </div>
            <Button asChild variant="ghost" size="sm" className="rounded-lg">
              <Link to="/projects">
                Все проекты
                <ArrowRight data-icon="inline-end" size={15} />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {upcoming.length === 0 ? (
              <EmptyState
                title="Пока нет активных проектов"
                description="Добавьте клиента и первый проект — здесь появятся сроки и следующие шаги."
                action={
                  <Button asChild variant="outline" className="mt-4 rounded-xl">
                    <Link to="/clients">
                      <Plus data-icon="inline-start" size={16} />
                      Добавить клиента
                    </Link>
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-border/70">
                {upcoming.map((project) => (
                  <li key={project.id} className="workspace-list-row">
                    <span className="list-marker">
                      <BriefcaseBusiness size={16} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{project.title}</p>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {project.clientName} ·{" "}
                        {project.nextAction || "Следующий шаг не указан"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={`status-pill status-${project.status.toLowerCase()}`}
                      >
                        {statusLabels[project.status]}
                      </span>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {formatDate(project.nextActionAt ?? project.deadlineAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="workspace-panel">
          <CardHeader className="border-b border-border/70 px-5 py-4">
            <p className="eyebrow">ПОСЛЕДНИЕ ПОСТУПЛЕНИЯ</p>
            <CardTitle className="mt-1 text-lg">Деньги</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {recentPayments.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm font-semibold">Поступлений пока нет</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Добавьте первую оплату в разделе «Деньги».
                </p>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="mt-4 rounded-lg"
                >
                  <Link to="/money">
                    Перейти к деньгам
                    <ArrowRight data-icon="inline-end" size={15} />
                  </Link>
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-border/70">
                {recentPayments.map((payment) => (
                  <li key={payment.id} className="workspace-list-row">
                    <span className="list-marker list-marker-green">
                      <Banknote size={16} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {payment.projectTitle}
                      </p>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {payment.clientName} · {formatDate(payment.paidAt)}
                      </p>
                    </div>
                    <p className="shrink-0 font-semibold text-emerald-700">
                      <AnimatedMoney
                        amount={payment.amountKopecks}
                        prefix="+"
                      />
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <ProjectReminders projects={projects} />

      <Card className="workspace-panel">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
          <div>
            <p className="eyebrow">КЛИЕНТСКИЕ КОНТАКТЫ</p>
            <CardTitle className="mt-1 text-lg">
              Кому написать или позвонить
            </CardTitle>
          </div>
          <Button asChild variant="ghost" size="sm" className="rounded-lg">
            <Link to="/clients">
              Все клиенты
              <ArrowRight data-icon="inline-end" size={15} />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {clientFollowUps.length === 0 ? (
            <div className="px-5 py-7 text-center">
              <p className="text-sm font-semibold">Напоминаний пока нет</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Добавьте следующий шаг и дату в карточке клиента — здесь
                появится план контактов.
              </p>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="mt-4 rounded-lg"
              >
                <Link to="/clients">
                  Открыть клиентов
                  <ArrowRight data-icon="inline-end" size={15} />
                </Link>
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border/70">
              {clientFollowUps.map((client) => {
                const status = getClientFollowUpStatus(client.nextContactAt)
                const label = !client.nextContactAt
                  ? "Без даты"
                  : status === "OVERDUE"
                    ? "Просрочено"
                    : status === "TODAY"
                      ? "Сегодня"
                      : "Запланировано"
                const variant =
                  status === "OVERDUE"
                    ? "destructive"
                    : status === "TODAY"
                      ? "secondary"
                      : "outline"
                return (
                  <li key={client.id}>
                    <a href={`/clients#client-${client.id}`} className="workspace-list-row rounded-none transition-colors outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
                      <span className="list-marker list-marker-red">
                        <PhoneCall size={16} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{client.name}</span>
                        <span className="mt-1 block truncate text-sm text-muted-foreground">
                          {client.nextContactAction || "Связаться с клиентом"}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <Badge variant={variant}>{label}</Badge>
                        <span className="mt-2 block text-xs text-muted-foreground">
                          {client.nextContactAt
                            ? formatDateTime(client.nextContactAt)
                            : client.phone}
                        </span>
                      </span>
                    </a>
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

export const Route = createFileRoute("/workspace")({ component: DashboardPage })
