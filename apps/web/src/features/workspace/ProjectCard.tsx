import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  CircleUserRound,
  Clock3,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  AnimatedMoney,
  AnimatedProgress,
} from "@/features/workspace/AnimatedNumber"
import { ProjectContacts } from "@/features/workspace/ProjectContacts"
import {
  formatDate,
  getProjectBalanceKopecks,
  getProjectPaidKopecks,
  updateProject,
  type WorkspaceProject,
} from "@/features/workspace/workspace.api"
import { pluralizeRu } from "@/lib/russianPlural"

export const projectStatusLabels: Record<WorkspaceProject["status"], string> = {
  ACCEPTED: "В работе",
  REVISION: "На доработке",
  COMPLETED: "Завершён",
}

export const ProjectCard = ({ project }: { project: WorkspaceProject }) => {
  const queryClient = useQueryClient()
  const paid = getProjectPaidKopecks(project)
  const balance = getProjectBalanceKopecks(project)
  const progress = Math.min(
    100,
    Math.max(0, Number((paid * 100n) / BigInt(project.totalKopecks)))
  )
  const paymentLabel =
    balance <= 0n
      ? "Оплачено полностью"
      : paid > 0n
        ? "Частично оплачено"
        : "Оплат пока нет"
  const PaymentIcon =
    balance <= 0n ? CheckCircle2 : paid > 0n ? CircleDollarSign : Clock3
  const detailsSummary = [
    `${project.contacts.length} ${pluralizeRu(project.contacts.length, ["контакт", "контакта", "контактов"])}`,
    `${project.payments.length} ${pluralizeRu(project.payments.length, ["оплата", "оплаты", "оплат"])}`,
    `${project.expenses.length} ${pluralizeRu(project.expenses.length, ["расход", "расхода", "расходов"])}`,
  ].join(" · ")

  const mutation = useMutation({
    mutationFn: (status: WorkspaceProject["status"]) =>
      updateProject(project.id, { status }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      toast.success("Статус проекта обновлён.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось изменить статус."
      ),
  })

  return (
    <Card className="workspace-panel record-card">
      <CardContent className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="list-marker">
              <BriefcaseBusiness size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold">
                <Link
                  to="/projects/$projectId"
                  params={{ projectId: project.id }}
                  className="rounded-sm outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {project.title}
                </Link>
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                <CircleUserRound size={14} aria-hidden="true" />
                <span className="truncate">{project.clientName}</span>
              </p>
            </div>
          </div>
          <label className="sr-only" htmlFor={`status-${project.id}`}>
            Статус проекта «{project.title}»
          </label>
          <select
            id={`status-${project.id}`}
            className="status-select"
            value={project.status}
            onChange={(event) =>
              mutation.mutate(event.target.value as WorkspaceProject["status"])
            }
            disabled={mutation.isPending}
          >
            {Object.entries(projectStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-sm">
            <CalendarDays
              size={15}
              className="shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="text-muted-foreground">Срок:</span>
            <span className="truncate font-medium">
              {formatDate(project.deadlineAt)}
            </span>
          </span>
          <Badge
            variant={balance <= 0n ? "secondary" : "outline"}
            className={`h-6 rounded-full px-2.5 ${balance <= 0n ? "text-emerald-700 dark:text-emerald-300" : paid > 0n ? "text-primary" : "text-muted-foreground"}`}
          >
            <PaymentIcon data-icon="inline-start" aria-hidden="true" />
            {paymentLabel}
          </Badge>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <AnimatedProgress
            className="progress-track project-card-progress"
            indicatorClassName=""
            label={`Оплата проекта ${project.title}`}
            value={progress}
          />
          <span className="min-w-10 text-right text-xs text-muted-foreground tabular-nums">
            {progress}%
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild size="sm" className="rounded-lg">
            <Link to="/projects/$projectId" params={{ projectId: project.id }}>
              Открыть проект
              <ArrowUpRight data-icon="inline-end" size={14} />
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-lg">
            <Link to="/money">
              <CircleDollarSign data-icon="inline-start" size={14} />
              Деньги проекта
            </Link>
          </Button>
        </div>

        <details className="project-card-details mt-3 border-t border-border/70 pt-3">
          <summary className="flex cursor-pointer items-center justify-between gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="min-w-0">
              <span className="font-medium">Контакты и финансы</span>
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {detailsSummary}
              </span>
            </span>
            <ChevronDown
              className="project-card-details-chevron"
              size={16}
              aria-hidden="true"
            />
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="project-card-contacts">
              <ProjectContacts
                projectId={project.id}
                contacts={project.contacts}
              />
            </div>
            <div className="grid content-start gap-3">
              <section className="project-card-secondary-panel">
                <h3 className="text-sm font-semibold">Финансы проекта</h3>
                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted-foreground">Получено</dt>
                    <dd className="mt-1 text-sm font-semibold">
                      <AnimatedMoney amount={paid} />
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        из <AnimatedMoney amount={project.totalKopecks} />
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Остаток</dt>
                    <dd className="mt-1 text-sm font-semibold">
                      {balance > 0n ? (
                        <AnimatedMoney amount={balance} />
                      ) : (
                        "Оплачено полностью"
                      )}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">
                  {project.payments.length}{" "}
                  {pluralizeRu(project.payments.length, [
                    "оплата",
                    "оплаты",
                    "оплат",
                  ])}
                  {" · "}
                  {project.expenses.length}{" "}
                  {pluralizeRu(project.expenses.length, [
                    "расход",
                    "расхода",
                    "расходов",
                  ])}
                </p>
              </section>

              {(project.nextAction || project.notes) && (
                <section className="project-card-secondary-panel">
                  <h3 className="text-sm font-semibold">По проекту</h3>
                  {project.nextAction && (
                    <div className="mt-2">
                      <p className="text-xs text-muted-foreground">
                        Следующий шаг
                      </p>
                      <p className="mt-1 text-sm">{project.nextAction}</p>
                    </div>
                  )}
                  {project.notes && (
                    <p className="project-note">{project.notes}</p>
                  )}
                </section>
              )}
            </div>
          </div>
        </details>
      </CardContent>
    </Card>
  )
}
