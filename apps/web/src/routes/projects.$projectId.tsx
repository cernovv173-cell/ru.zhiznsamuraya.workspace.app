import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import {
  ArrowLeft,
  Banknote,
  ChevronDown,
  CircleDollarSign,
  CircleUserRound,
  Globe,
  ListChecks,
  Trash2,
  UsersRound,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import { toast } from "sonner"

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

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
} from "@/features/workspace/WorkspaceUI"
import { ProjectEditor } from "@/features/workspace/ProjectEditor"
import { ProjectApprovals } from "@/features/workspace/ProjectApprovals"
import { ProjectChangeRequests } from "@/features/workspace/ProjectChangeRequests"
import { ProjectContacts } from "@/features/workspace/ProjectContacts"
import { ProjectContactInteractions } from "@/features/workspace/ProjectContactInteractions"
import { ProjectFilesSection } from "@/features/workspace/ProjectFiles"
import { ProjectMaterials } from "@/features/workspace/ProjectMaterials"
import { ProjectEstimate } from "@/features/workspace/ProjectEstimate"
import { ProjectPaymentPlan } from "@/features/workspace/ProjectPaymentPlan"
import { ProjectPortalControl } from "@/features/workspace/ProjectPortalControl"
import { ProjectProfitability } from "@/features/workspace/ProjectProfitability"
import { ProjectRegistrarCredentials } from "@/features/workspace/ProjectRegistrarCredentials"
import { ProjectRenewals } from "@/features/workspace/ProjectRenewals"
import { ProjectTasks } from "@/features/workspace/ProjectTasks"
import { ProjectStages } from "@/features/workspace/ProjectStages"
import { ProjectHistory } from "@/features/workspace/ProjectHistory"
import { ProjectWebsiteChecklist } from "@/features/workspace/ProjectWebsiteChecklist"
import { ProjectWorkLogSection } from "@/features/workspace/ProjectWorkLogSection"
import {
  AnimatedMoney,
  AnimatedNumber,
} from "@/features/workspace/AnimatedNumber"
import {
  deleteProject,
  getProjectBalanceKopecks,
  getProjectPaidKopecks,
  getWorkspace,
  rememberRecentProject,
} from "@/features/workspace/workspace.api"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import { pluralizeRu } from "@/lib/russianPlural"

const DeleteProjectAction = ({
  projectId,
  title,
}: {
  projectId: string
  title: string
}) => {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState("")
  const mutation = useMutation({
    mutationFn: () => deleteProject(projectId, confirmation.trim()),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setOpen(false)
      setConfirmation("")
      if (result.storageCleanupFailed > 0) {
        toast.error(
          `Проект удалён, но ${result.storageCleanupFailed} ${pluralizeRu(result.storageCleanupFailed, ["файл", "файла", "файлов"])} не удалось удалить из хранилища. Проверьте их в облачном хранилище.`
        )
      } else {
        toast.success("Проект и связанные с ним данные удалены.")
      }
      await navigate({ to: "/projects" })
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось удалить проект."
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
        variant="destructive"
        className="rounded-xl"
        onClick={() => setOpen(true)}
      >
        <Trash2 data-icon="inline-start" size={16} />
        Удалить проект
      </Button>
      <AlertDialog open={open} onOpenChange={closeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Удалить проект без возможности восстановления?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Будут удалены «{title}», все связанные оплаты и расходы, этапы,
              задачи, согласования, файлы, заметки и доступ клиента по ссылке.
              Это действие необратимо.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <label
              htmlFor={`delete-project-confirm-${projectId}`}
              className="text-sm font-medium"
            >
              Чтобы продолжить, введите название проекта
            </label>
            <Input
              id={`delete-project-confirm-${projectId}`}
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
              placeholder={title}
              className="rounded-xl"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutation.isPending}>
              Оставить проект
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={mutation.isPending || confirmation.trim() !== title}
              onClick={(event) => {
                event.preventDefault()
                mutation.mutate()
              }}
            >
              {mutation.isPending ? "Удаляем…" : "Удалить навсегда"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

const ProjectSectionGroup = ({
  title,
  description,
  sectionCount,
  icon: Icon,
  children,
}: {
  title: string
  description: string
  sectionCount: number
  icon: LucideIcon
  children: ReactNode
}) => (
  <details className="project-detail-group overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm">
    <summary className="project-detail-group-summary flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5">
      <span className="flex min-w-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Icon size={18} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
            {description}
          </span>
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
        <span className="hidden text-xs sm:inline">
          {sectionCount}{" "}
          {pluralizeRu(sectionCount, ["раздел", "раздела", "разделов"])}
        </span>
        <ChevronDown
          className="project-detail-group-chevron"
          size={17}
          aria-hidden="true"
        />
      </span>
    </summary>
    <div className="project-detail-group-content grid gap-3 border-t border-border/70 p-3 sm:p-4">
      {children}
    </div>
  </details>
)

const ProjectDetailsPage = () => {
  const { projectId } = Route.useParams()
  const query = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })
  useEffect(() => rememberRecentProject(projectId), [projectId])

  if (query.isPending)
    return (
      <WorkspaceLayout title="Проект">
        <LoadingState label="Открываем проект…" />
      </WorkspaceLayout>
    )
  if (query.isError || !query.data)
    return (
      <WorkspaceLayout title="Проект">
        <ErrorState onRetry={() => void query.refetch()} />
      </WorkspaceLayout>
    )

  const project = query.data.projects.find((item) => item.id === projectId)
  if (!project)
    return (
      <WorkspaceLayout title="Проект не найден">
        <EmptyState
          title="Не удалось найти проект"
          description="Возможно, проект удалён или ссылка устарела. Вернитесь к списку проектов."
          action={
            <Button asChild className="mt-4 rounded-xl">
              <Link to="/projects">
                <ArrowLeft data-icon="inline-start" size={16} />К списку
                проектов
              </Link>
            </Button>
          }
        />
      </WorkspaceLayout>
    )

  const client = query.data.clients.find((item) => item.id === project.clientId)
  const paid = getProjectPaidKopecks(project)
  const balance = getProjectBalanceKopecks(project)

  return (
    <WorkspaceLayout
      title={project.title}
      description="Оплаты, ход работ, клиент и обслуживание сайта — по разделам."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <DeleteProjectAction projectId={project.id} title={project.title} />
          <Button asChild variant="outline" className="rounded-xl">
            <Link to="/projects">
              <ArrowLeft data-icon="inline-start" size={16} />К проектам
            </Link>
          </Button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm">
        <CircleUserRound
          size={16}
          className="text-primary"
          aria-hidden="true"
        />
        <span className="text-muted-foreground">Клиент:</span>
        <span className="font-semibold">{project.clientName}</span>
      </div>

      <section
        className="grid gap-3 sm:grid-cols-3"
        aria-label="Сводка по оплате проекта"
      >
        <MetricCard
          label="СТОИМОСТЬ"
          value={<AnimatedMoney amount={project.totalKopecks} />}
          detail="Согласованная стоимость проекта"
          icon={Banknote}
          tone="sand"
        />
        <MetricCard
          label="ПОЛУЧЕНО"
          value={<AnimatedMoney amount={paid} />}
          detail={
            <>
              <AnimatedNumber value={project.payments.length} />{" "}
              {pluralizeRu(project.payments.length, [
                "запись об оплате",
                "записи об оплате",
                "записей об оплате",
              ])}
            </>
          }
          icon={CircleDollarSign}
          tone="green"
        />
        <MetricCard
          label="ОСТАТОК"
          value={<AnimatedMoney amount={balance > 0n ? balance : 0n} />}
          detail={
            balance > 0n ? "Ещё ожидает оплаты" : "Проект полностью оплачен"
          }
          icon={Banknote}
          tone={balance > 0n ? "blue" : "green"}
        />
      </section>

      <ProjectStages projectId={project.id} stages={project.stages} />

      <ProjectSectionGroup
        title="Деньги и условия"
        description="План оплат, смета для клиента и рентабельность"
        sectionCount={3}
        icon={CircleDollarSign}
      >
        <ProjectPaymentPlan
          projectId={project.id}
          stages={project.paymentStages}
        />
        <ProjectEstimate project={project} client={client} />
        <ProjectProfitability project={project} />
      </ProjectSectionGroup>

      <ProjectSectionGroup
        title="Работа и сдача"
        description="Задачи, файлы, согласования, материалы и журнал работ"
        sectionCount={7}
        icon={ListChecks}
      >
        <ProjectTasks
          projectId={project.id}
          tasks={project.tasks}
          files={project.files}
        />
        <ProjectFilesSection projectId={project.id} files={project.files} />
        <ProjectApprovals
          projectId={project.id}
          approvals={project.approvals}
          files={project.files}
        />
        <ProjectMaterials
          projectId={project.id}
          materials={project.materials}
          files={project.files}
        />
        <ProjectChangeRequests
          projectId={project.id}
          changeRequests={project.changeRequests}
        />
        <ProjectWebsiteChecklist
          projectId={project.id}
          checks={project.checks}
          files={project.files}
        />
        <ProjectWorkLogSection
          projectId={project.id}
          workLogs={project.workLogs}
        />
      </ProjectSectionGroup>

      <ProjectSectionGroup
        title="Клиент и связь"
        description="Сведения о проекте, доступ клиента, контакты и история общения"
        sectionCount={4}
        icon={UsersRound}
      >
        <ProjectEditor
          key={`${project.id}-${project.updatedAt}`}
          project={project}
        />
        <ProjectPortalControl
          projectId={project.id}
          hasActiveShare={project.portalHasActiveShare}
          expiresAt={project.portalShareExpiresAt}
        />
        <ProjectContacts projectId={project.id} contacts={project.contacts} />
        <ProjectContactInteractions
          projectId={project.id}
          clientContact={{
            name: client?.name ?? project.clientName,
            phone: client?.phone ?? "",
          }}
          contacts={project.contacts}
        />
      </ProjectSectionGroup>

      <ProjectSectionGroup
        title="Сайт и обслуживание"
        description="Продления домена, хостинга и учётные данные"
        sectionCount={2}
        icon={Globe}
      >
        <ProjectRenewals projectId={project.id} renewals={project.renewals} />
        <ProjectRegistrarCredentials projectId={project.id} />
      </ProjectSectionGroup>

      <ProjectHistory projectId={project.id} />
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/projects/$projectId")({
  component: ProjectDetailsPage,
})
