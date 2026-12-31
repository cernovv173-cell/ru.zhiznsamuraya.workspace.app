import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import {
  BriefcaseBusiness,
  CalendarClock,
  CirclePlus,
  Pencil,
  Search,
  Trash2,
  UserRound,
} from "lucide-react"
import { useMemo, useState } from "react"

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
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { toast } from "sonner"
import {
  AnimatedMoney,
  AnimatedNumber,
} from "@/features/workspace/AnimatedNumber"
import { ClientEditor } from "@/features/workspace/ClientEditor"
import { ClientInteractions } from "@/features/workspace/ClientInteractions"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import {
  deleteClient,
  formatDateTime,
  getClientFollowUpStatus,
  getWorkspace,
  type ClientStatus,
  type WorkspaceClient,
  type WorkspaceProject,
} from "@/features/workspace/workspace.api"
import { pluralizeRu } from "@/lib/russianPlural"

const statusLabels: Record<ClientStatus, string> = {
  LEAD: "Новый",
  ACTIVE: "В работе",
  PAUSED: "Пауза",
  ARCHIVED: "Архив",
}

const statusVariants: Record<
  ClientStatus,
  "default" | "secondary" | "outline"
> = {
  LEAD: "secondary",
  ACTIVE: "default",
  PAUSED: "outline",
  ARCHIVED: "outline",
}

const contactPreferenceLabels: Record<
  WorkspaceClient["contactPreference"],
  string
> = {
  PHONE: "Телефон",
  EMAIL: "Электронная почта",
  TELEGRAM: "Telegram",
  WHATSAPP: "WhatsApp",
  OTHER: "Другое",
}

const ClientDeleteAction = ({
  client,
  projectCount,
}: {
  client: WorkspaceClient
  projectCount: number
}) => {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState("")
  const mutation = useMutation({
    mutationFn: () => deleteClient(client.id, confirmation.trim()),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setOpen(false)
      setConfirmation("")
      toast.success("Карточка клиента удалена.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось удалить клиента."
      ),
  })

  const closeDialog = (nextOpen: boolean) => {
    if (mutation.isPending) return
    setOpen(nextOpen)
    if (!nextOpen) setConfirmation("")
  }

  return (
    <>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        className="size-8 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        aria-label={`Удалить клиента «${client.name}»`}
        onClick={() => setOpen(true)}
      >
        <Trash2 size={15} aria-hidden="true" />
      </Button>
      <AlertDialog open={open} onOpenChange={closeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {projectCount > 0
                ? "Сначала удалите проекты"
                : "Удалить клиента?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {projectCount > 0
                ? `У клиента «${client.name}» есть ${projectCount} ${pluralizeRu(projectCount, ["проект", "проекта", "проектов"])}. Сначала удалите каждый проект из его карточки. Это защищает связанные оплаты и документы от случайного удаления.`
                : `Карточка «${client.name}» и история контактов будут удалены без возможности восстановления. Это действие нельзя отменить.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {projectCount === 0 && (
            <div className="grid gap-2">
              <label
                htmlFor={`delete-client-confirm-${client.id}`}
                className="text-sm font-medium"
              >
                Для подтверждения введите имя клиента
              </label>
              <Input
                id={`delete-client-confirm-${client.id}`}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="off"
                placeholder={client.name}
                className="rounded-xl"
              />
            </div>
          )}
          <AlertDialogFooter>
            {projectCount > 0 ? (
              <AlertDialogAction>Понятно</AlertDialogAction>
            ) : (
              <>
                <AlertDialogCancel disabled={mutation.isPending}>
                  Отмена
                </AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  disabled={
                    mutation.isPending || confirmation.trim() !== client.name
                  }
                  onClick={(event) => {
                    event.preventDefault()
                    mutation.mutate()
                  }}
                >
                  {mutation.isPending ? "Удаляем…" : "Удалить клиента"}
                </AlertDialogAction>
              </>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

const ClientCard = ({
  client,
  projects,
  onEdit,
}: {
  client: WorkspaceClient
  projects: WorkspaceProject[]
  onEdit: (client: WorkspaceClient) => void
}) => {
  const clientProjects = projects.filter(
    (project) => project.clientId === client.id
  )
  const followUpStatus = getClientFollowUpStatus(client.nextContactAt)
  const followUpLabel = !client.nextContactAt
    ? "Без даты"
    : followUpStatus === "OVERDUE"
      ? "Просрочено"
      : followUpStatus === "TODAY"
        ? "Сегодня"
        : "Запланировано"
  const followUpVariant =
    followUpStatus === "OVERDUE"
      ? "destructive"
      : followUpStatus === "TODAY"
        ? "secondary"
        : "outline"
  const balance = clientProjects.reduce((sum, project) => {
    const paid = project.payments.reduce(
      (paymentSum, payment) => paymentSum + BigInt(payment.amountKopecks),
      0n
    )
    const remaining = BigInt(project.totalKopecks) - paid
    return (
      sum + (remaining > 0n && project.status !== "COMPLETED" ? remaining : 0n)
    )
  }, 0n)

  return (
    <Card id={`client-${client.id}`} className="workspace-panel record-card">
      <CardContent className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="list-marker">
              <UserRound size={17} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold">
                {client.name}
              </h2>
              {client.company && (
                <p className="mt-0.5 truncate text-sm text-muted-foreground">
                  {client.company}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={statusVariants[client.status]}>
              {statusLabels[client.status]}
            </Badge>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 rounded-lg px-2.5"
              aria-label={`Изменить карточку клиента «${client.name}»`}
              onClick={() => onEdit(client)}
            >
              <Pencil data-icon="inline-start" size={14} />
              Изменить
            </Button>
            <ClientDeleteAction
              client={client}
              projectCount={clientProjects.length}
            />
          </div>
        </div>

        <div className="client-contact-row">
          <a href={`tel:${client.phone.replace(/[^\d+]/gu, "")}`}>
            {client.phone}
          </a>
          {client.email && (
            <a href={`mailto:${client.email}`}>{client.email}</a>
          )}
        </div>

        <div className="client-card-details">
          {client.website && (
            <a href={client.website} target="_blank" rel="noreferrer">
              {client.website}
            </a>
          )}
          {client.address && <p>{client.address}</p>}
          {client.source && <p>Источник: {client.source}</p>}
          {client.assignedTo && <p>Ответственный: {client.assignedTo}</p>}
          {client.lastRequestedService && (
            <p>Последняя услуга: {client.lastRequestedService}</p>
          )}
          <p>
            Удобная связь: {contactPreferenceLabels[client.contactPreference]}
          </p>
        </div>
        {client.notes && <p className="project-note">{client.notes}</p>}

        {(client.nextContactAction || client.nextContactAt) && (
          <div className="client-followup">
            <span className="client-followup-icon">
              <CalendarClock size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-muted-foreground">
                Следующий контакт
              </p>
              <p className="mt-1 truncate text-sm font-medium">
                {client.nextContactAction || "Связаться с клиентом"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatDateTime(client.nextContactAt)}
              </p>
            </div>
            <Badge variant={followUpVariant}>{followUpLabel}</Badge>
          </div>
        )}

        <div className="client-card-footer">
          <span>
            <BriefcaseBusiness size={14} aria-hidden="true" />
            <AnimatedNumber value={clientProjects.length} />{" "}
            {pluralizeRu(clientProjects.length, [
              "проект",
              "проекта",
              "проектов",
            ])}
          </span>
          <span
            className={
              balance > 0n ? "text-foreground" : "text-muted-foreground"
            }
          >
            {balance > 0n ? (
              <>
                К оплате <AnimatedMoney amount={balance} />
              </>
            ) : (
              "Нет долга"
            )}
          </span>
        </div>
        <ClientInteractions client={client} />
      </CardContent>
    </Card>
  )
}

const ClientsPage = () => {
  const query = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<ClientStatus | "ALL">("ALL")
  const [serviceFilter, setServiceFilter] = useState("ALL")
  const [deadlineFilter, setDeadlineFilter] = useState<
    "ALL" | "OVERDUE" | "TODAY" | "UPCOMING" | "NONE"
  >("ALL")
  const [showForm, setShowForm] = useState(false)
  const [editingClient, setEditingClient] = useState<WorkspaceClient | null>(
    null
  )
  const clients = useMemo(
    () => query.data?.clients ?? [],
    [query.data?.clients]
  )
  const projects = query.data?.projects ?? []
  const serviceOptions = useMemo(
    () =>
      [...new Set(clients.map((client) => client.lastRequestedService).filter((service): service is string => Boolean(service)))].sort((a, b) => a.localeCompare(b, "ru")),
    [clients]
  )
  const visibleClients = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("ru")
    return clients.filter((client) => {
      const matchesSearch =
        !needle ||
        `${client.name} ${client.company} ${client.phone} ${client.email} ${client.website} ${client.address} ${client.source} ${client.notes} ${client.lastRequestedService ?? ""}`
          .toLocaleLowerCase("ru")
          .includes(needle)
      const followUpStatus = getClientFollowUpStatus(client.nextContactAt)
      const matchesDeadline =
        deadlineFilter === "ALL" ||
        (deadlineFilter === "NONE" && !client.nextContactAt) ||
        (deadlineFilter !== "NONE" && followUpStatus === deadlineFilter)
      return (
        matchesSearch &&
        (statusFilter === "ALL" || client.status === statusFilter) &&
        (serviceFilter === "ALL" || client.lastRequestedService === serviceFilter) &&
        matchesDeadline
      )
    })
  }, [clients, deadlineFilter, search, serviceFilter, statusFilter])

  const closeEditor = () => {
    setShowForm(false)
    setEditingClient(null)
  }
  const showNewClientForm = () => {
    if (showForm && !editingClient) {
      setShowForm(false)
      return
    }
    setEditingClient(null)
    setShowForm(true)
  }

  if (query.isPending)
    return (
      <WorkspaceLayout title="Клиенты">
        <LoadingState label="Загружаем список клиентов…" />
      </WorkspaceLayout>
    )
  if (query.isError || !query.data)
    return (
      <WorkspaceLayout title="Клиенты">
        <ErrorState onRetry={() => void query.refetch()} />
      </WorkspaceLayout>
    )

  return (
    <WorkspaceLayout
      title="Клиенты"
      description="Контакты, этап работы, заметки и связанные проекты — в одной закрытой карточке."
      action={
        <Button
          className="rounded-xl"
          onClick={showNewClientForm}
          aria-expanded={showForm}
        >
          <CirclePlus data-icon="inline-start" size={16} />
          {showForm && !editingClient ? "Свернуть" : "Новый клиент"}
        </Button>
      }
    >
      {showForm && (
        <ClientEditor
          key={editingClient?.id ?? "new-client"}
          client={editingClient ?? undefined}
          onDone={closeEditor}
        />
      )}

      <div className="workspace-toolbar flex-wrap">
        <div>
          <p className="text-sm font-semibold">Ваша база</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {visibleClients.length === clients.length ? (
              <>
                <AnimatedNumber value={clients.length} />{" "}
                {pluralizeRu(clients.length, ["клиент", "клиента", "клиентов"])}
              </>
            ) : (
              <>
                Показано <AnimatedNumber value={visibleClients.length} /> из{" "}
                <AnimatedNumber value={clients.length} />
              </>
            )}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
              size={16}
              aria-hidden="true"
            />
            <Input
              aria-label="Найти клиента"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Имя, компания, почта…"
              className="h-10 rounded-xl pl-9"
            />
          </div>
          <NativeSelect
            aria-label="Фильтр по статусу клиента"
            className="w-36 shrink-0"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as ClientStatus | "ALL")
            }
          >
            <NativeSelectOption value="ALL">Все статусы</NativeSelectOption>
            {Object.entries(statusLabels).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Фильтр по услуге"
            className="w-40 shrink-0"
            value={serviceFilter}
            onChange={(event) => setServiceFilter(event.target.value)}
          >
            <NativeSelectOption value="ALL">Все услуги</NativeSelectOption>
            {serviceOptions.map((service) => (
              <NativeSelectOption key={service} value={service}>
                {service}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Фильтр по сроку следующего контакта"
            className="w-44 shrink-0"
            value={deadlineFilter}
            onChange={(event) =>
              setDeadlineFilter(event.target.value as typeof deadlineFilter)
            }
          >
            <NativeSelectOption value="ALL">Любой срок</NativeSelectOption>
            <NativeSelectOption value="OVERDUE">Просрочен</NativeSelectOption>
            <NativeSelectOption value="TODAY">Сегодня</NativeSelectOption>
            <NativeSelectOption value="UPCOMING">Предстоит</NativeSelectOption>
            <NativeSelectOption value="NONE">Без срока</NativeSelectOption>
          </NativeSelect>
        </div>
      </div>

      {visibleClients.length === 0 ? (
        <EmptyState
          title={
            clients.length === 0 ? "Клиентов пока нет" : "Ничего не найдено"
          }
          description={
            clients.length === 0
              ? "Создайте первую карточку — и связывайте с ней проекты и оплаты."
              : "Измените запрос или фильтр статуса, чтобы найти нужного клиента."
          }
          action={
            clients.length === 0 ? (
              <Button className="mt-4 rounded-xl" onClick={showNewClientForm}>
                <CirclePlus data-icon="inline-start" size={16} />
                Добавить клиента
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className="record-grid" aria-label="Список клиентов">
          {visibleClients.map((client) => (
            <ClientCard
              key={client.id}
              client={client}
              projects={projects}
              onEdit={(selectedClient) => {
                setEditingClient(selectedClient)
                setShowForm(true)
              }}
            />
          ))}
        </section>
      )}
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/clients")({ component: ClientsPage })
