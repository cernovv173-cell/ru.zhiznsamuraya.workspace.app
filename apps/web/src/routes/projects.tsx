import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  createFileRoute,
  Link,
  Outlet,
  useRouterState,
} from "@tanstack/react-router"
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  CirclePlus,
  CircleUserRound,
} from "lucide-react"
import { type FormEvent, useMemo, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/features/workspace/WorkspaceUI"
import {
  AnimatedMoney,
  AnimatedNumber,
  AnimatedProgress,
} from "@/features/workspace/AnimatedNumber"
import { ProjectContacts } from "@/features/workspace/ProjectContacts"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import {
  createProject,
  formatDate,
  formatMoney,
  fromDateInputValue,
  getProjectBalanceKopecks,
  getProjectPaidKopecks,
  getProjectTemplates,
  getWorkspace,
  rublesToKopecks,
  updateProject,
  type NewProject,
  type WorkspaceProject,
} from "@/features/workspace/workspace.api"
import { getServicePrices } from "@/features/workspace/service-prices.api"
import { getEffectiveServicePriceKopecks } from "@/lib/servicePricing"
import { pluralizeRu } from "@/lib/russianPlural"

const statusLabels: Record<WorkspaceProject["status"], string> = {
  ACCEPTED: "В работе",
  REVISION: "На доработке",
  COMPLETED: "Завершён",
}

const toRublesInput = (kopecks: string) => {
  const amount = BigInt(kopecks)
  return `${amount / 100n}.${(amount % 100n).toString().padStart(2, "0")}`
}

const ProjectForm = ({ onDone }: { onDone: () => void }) => {
  const queryClient = useQueryClient()
  const workspace = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })
  const templatesQuery = useQuery({
    queryKey: ["project-templates"],
    queryFn: getProjectTemplates,
  })
  const servicePricesQuery = useQuery({
    queryKey: ["service-prices"],
    queryFn: getServicePrices,
  })
  const clients = workspace.data?.clients ?? []
  const [clientId, setClientId] = useState("")
  const selectedClientId = clientId || clients[0]?.id || ""
  const [title, setTitle] = useState("")
  const [templateId, setTemplateId] = useState("")
  const [servicePriceId, setServicePriceId] = useState("")
  const [total, setTotal] = useState("")
  const [deadline, setDeadline] = useState("")
  const [nextAction, setNextAction] = useState("")
  const [notes, setNotes] = useState("")
  const mutation = useMutation({
    mutationFn: (input: NewProject) => createProject(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setTitle("")
      setTemplateId("")
      setServicePriceId("")
      setTotal("")
      setDeadline("")
      setNextAction("")
      setNotes("")
      onDone()
      toast.success("Проект добавлен.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось создать проект."
      ),
  })
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const totalKopecks = rublesToKopecks(total)
    if (!totalKopecks) {
      toast.error("Укажите положительную стоимость проекта.")
      return
    }
    mutation.mutate({
      clientId: selectedClientId,
      templateId: templateId || null,
      title: title.trim(),
      totalKopecks,
      deadlineAt: fromDateInputValue(deadline),
      nextAction: nextAction.trim(),
      nextActionAt: null,
      notes: notes.trim(),
    })
  }

  if (workspace.isPending)
    return (
      <Card className="workspace-panel">
        <CardContent className="p-5">
          <LoadingState label="Загружаем клиентов…" />
        </CardContent>
      </Card>
    )
  if (clients.length === 0) {
    return (
      <Card className="workspace-panel">
        <CardContent className="p-5">
          <EmptyState
            title="Для проекта нужен клиент"
            description="Сначала создайте карточку клиента — тогда проект можно будет связать с контактами."
            action={
              <Button asChild className="mt-4 rounded-xl">
                <Link to="/clients">
                  <CircleUserRound data-icon="inline-start" size={16} />
                  Добавить клиента
                </Link>
              </Button>
            }
          />
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="workspace-panel">
      <CardContent className="p-5 sm:p-6">
        <div className="mb-5">
          <p className="eyebrow">НОВАЯ КАРТОЧКА</p>
          <h2 className="mt-1 text-lg font-semibold">Создать проект</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Свяжите заказ с клиентом и зафиксируйте следующий шаг.
          </p>
        </div>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <div className="grid gap-2">
            <Label htmlFor="project-client">Клиент *</Label>
            <select
              id="project-client"
              required
              value={selectedClientId}
              onChange={(event) => setClientId(event.target.value)}
              className="form-select"
            >
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name} · {client.phone}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="project-service-price">Цена из прайса</Label>
            <select
              id="project-service-price"
              className="form-select"
              value={servicePriceId}
              onChange={(event) => {
                const item = servicePricesQuery.data?.items.find(
                  (priceItem) => priceItem.id === event.target.value
                )
                setServicePriceId(event.target.value)
                if (item) {
                  setTitle(item.title)
                  setTotal(toRublesInput(getEffectiveServicePriceKopecks(item)))
                }
              }}
            >
              <option value="">Без выбора · ввести вручную</option>
              {(servicePricesQuery.data?.items ?? [])
                .filter((item) => item.active)
                .map((item) => {
                  const effectivePrice = getEffectiveServicePriceKopecks(item)
                  const hasActivePromotion =
                    effectivePrice !== item.priceKopecks
                  return (
                    <option key={item.id} value={item.id}>
                      {item.title} · от {formatMoney(effectivePrice)}
                      {hasActivePromotion
                        ? ` (вместо ${formatMoney(item.priceKopecks)})`
                        : ""}
                    </option>
                  )
                })}
            </select>
            {servicePricesQuery.isError ? (
              <p className="text-xs text-muted-foreground">
                Не удалось загрузить прайс. Можно указать стоимость вручную.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Выбранная услуга подставит название и стартовую цену; оба поля
                можно изменить.{" "}
                <Link
                  to="/price-list"
                  className="font-medium text-primary hover:underline"
                >
                  Настроить прайс
                </Link>
              </p>
            )}
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="project-title">Название проекта *</Label>
            <Input
              id="project-title"
              required
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Например, сайт компании"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="project-total">Стоимость проекта, ₽ *</Label>
            <Input
              id="project-total"
              required
              inputMode="decimal"
              type="number"
              min="0.01"
              step="0.01"
              value={total}
              onChange={(event) => setTotal(event.target.value)}
              placeholder="0,00"
            />
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="project-template">Шаблон задач и проверок</Label>
            <select
              id="project-template"
              value={templateId}
              onChange={(event) => setTemplateId(event.target.value)}
              className="form-select"
            >
              <option value="">Без шаблона · стандартный чек-лист</option>
              {(templatesQuery.data?.templates ?? []).map((template) => (
                <option key={template.id} value={template.id}>
                  {template.title} · {template.taskTitles.length}{" "}
                  {pluralizeRu(template.taskTitles.length, [
                    "задача",
                    "задачи",
                    "задач",
                  ])}
                  , {template.checkTitles.length}{" "}
                  {pluralizeRu(template.checkTitles.length, [
                    "проверка",
                    "проверки",
                    "проверок",
                  ])}
                </option>
              ))}
            </select>
            {templatesQuery.isError && (
              <p className="text-xs text-muted-foreground">
                Не удалось загрузить шаблоны. Можно создать проект без шаблона.
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="project-deadline">Срок</Label>
            <Input
              id="project-deadline"
              type="date"
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="project-next-action">Следующий шаг</Label>
            <Input
              id="project-next-action"
              maxLength={500}
              value={nextAction}
              onChange={(event) => setNextAction(event.target.value)}
              placeholder="Например, согласовать макет"
            />
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="project-notes">Заметка</Label>
            <Input
              id="project-notes"
              maxLength={5000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Что важно помнить по заказу"
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button className="h-10 rounded-xl" disabled={mutation.isPending}>
              <CirclePlus data-icon="inline-start" size={16} />
              {mutation.isPending ? "Сохраняем…" : "Создать проект"}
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

const ProjectCard = ({ project }: { project: WorkspaceProject }) => {
  const queryClient = useQueryClient()
  const paid = getProjectPaidKopecks(project)
  const balance = getProjectBalanceKopecks(project)
  const progress = Math.min(
    100,
    Math.max(0, Number((paid * 100n) / BigInt(project.totalKopecks)))
  )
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
      <CardContent className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="list-marker">
              <BriefcaseBusiness size={17} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold">
                <Link
                  to="/projects/$projectId"
                  params={{ projectId: project.id }}
                  className="rounded-sm outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {project.title}
                </Link>
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <CircleUserRound size={14} aria-hidden="true" />
                {project.clientName}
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
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="project-meta-row">
          <span>
            <CalendarDays size={14} aria-hidden="true" />
            Срок: {formatDate(project.deadlineAt)}
          </span>
          <span>
            {project.nextAction
              ? `Следующий шаг: ${project.nextAction}`
              : "Следующий шаг не указан"}
          </span>
        </div>
        <div className="project-payment-summary">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Получено</p>
              <p className="mt-1 font-semibold">
                <AnimatedMoney amount={paid} />{" "}
                <span className="font-normal text-muted-foreground">
                  из <AnimatedMoney amount={project.totalKopecks} />
                </span>
              </p>
            </div>
            <p className="text-right text-xs text-muted-foreground">
              {balance > 0n ? (
                <>
                  Осталось <AnimatedMoney amount={balance} />
                </>
              ) : (
                "Оплачено полностью"
              )}
            </p>
          </div>
          <AnimatedProgress
            className="progress-track"
            indicatorClassName=""
            label={`Оплата проекта ${project.title}`}
            value={progress}
          />
        </div>
        {project.notes && <p className="project-note">{project.notes}</p>}
        <ProjectContacts projectId={project.id} contacts={project.contacts} />
        <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-4 text-xs text-muted-foreground">
          <span>
            <AnimatedNumber value={project.payments.length} />{" "}
            {pluralizeRu(project.payments.length, [
              "оплата",
              "оплаты",
              "оплат",
            ])}{" "}
            · <AnimatedNumber value={project.expenses.length} />{" "}
            {pluralizeRu(project.expenses.length, [
              "расход",
              "расхода",
              "расходов",
            ])}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/projects/$projectId"
              params={{ projectId: project.id }}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              Открыть проект
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
            <Link
              to="/money"
              className="inline-flex items-center gap-1 font-semibold text-muted-foreground hover:text-primary hover:underline"
            >
              Деньги проекта
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

const ProjectsPage = () => {
  const query = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })
  const [showForm, setShowForm] = useState(false)
  const [status, setStatus] = useState("ALL")
  const projects = useMemo(
    () => query.data?.projects ?? [],
    [query.data?.projects]
  )
  const visibleProjects = useMemo(
    () =>
      projects.filter(
        (project) => status === "ALL" || project.status === status
      ),
    [projects, status]
  )
  const isProjectDetails = useRouterState({
    select: (state) => state.location.pathname !== "/projects",
  })

  if (isProjectDetails) return <Outlet />
  if (query.isPending)
    return (
      <WorkspaceLayout title="Проекты">
        <LoadingState label="Загружаем проекты…" />
      </WorkspaceLayout>
    )
  if (query.isError || !query.data)
    return (
      <WorkspaceLayout title="Проекты">
        <ErrorState onRetry={() => void query.refetch()} />
      </WorkspaceLayout>
    )

  return (
    <WorkspaceLayout
      title="Проекты"
      description="Держите рядом сроки, договорённости и прогресс оплат."
      action={
        <Button
          className="rounded-xl"
          onClick={() => setShowForm((value) => !value)}
          aria-expanded={showForm}
        >
          <CirclePlus data-icon="inline-start" size={16} />
          {showForm ? "Свернуть" : "Новый проект"}
        </Button>
      }
    >
      {showForm && <ProjectForm onDone={() => setShowForm(false)} />}
      <div className="workspace-toolbar">
        <div>
          <p className="text-sm font-semibold">
            <AnimatedNumber value={projects.length} />{" "}
            {pluralizeRu(projects.length, ["проект", "проекта", "проектов"])}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Все заказы и их состояние
          </p>
        </div>
        <label className="grid w-full gap-1.5 text-xs font-semibold text-muted-foreground sm:max-w-[220px]">
          <span>ПОКАЗАТЬ</span>
          <select
            className="form-select form-select-compact"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="ALL">Все статусы</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {visibleProjects.length === 0 ? (
        <EmptyState
          title={
            projects.length === 0
              ? "Проектов пока нет"
              : "В этом статусе проектов нет"
          }
          description={
            projects.length === 0
              ? "Создайте проект после добавления клиента — здесь будет виден весь ход работы."
              : "Выберите другой статус или создайте новый проект."
          }
          action={
            projects.length === 0 ? (
              <Button
                className="mt-4 rounded-xl"
                onClick={() => setShowForm(true)}
              >
                <CirclePlus data-icon="inline-start" size={16} />
                Создать проект
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className="record-grid" aria-label="Список проектов">
          {visibleProjects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </section>
      )}
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/projects")({ component: ProjectsPage })
