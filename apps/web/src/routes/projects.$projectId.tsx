import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  ArrowLeft,
  Banknote,
  CircleDollarSign,
  CircleUserRound,
} from "lucide-react"

import { Button } from "@/components/ui/button"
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
import { ProjectFilesSection } from "@/features/workspace/ProjectFiles"
import { ProjectMaterials } from "@/features/workspace/ProjectMaterials"
import { ProjectEstimate } from "@/features/workspace/ProjectEstimate"
import { ProjectPaymentPlan } from "@/features/workspace/ProjectPaymentPlan"
import { ProjectPortalControl } from "@/features/workspace/ProjectPortalControl"
import { ProjectProfitability } from "@/features/workspace/ProjectProfitability"
import { ProjectRegistrarCredentials } from "@/features/workspace/ProjectRegistrarCredentials"
import { ProjectRenewals } from "@/features/workspace/ProjectRenewals"
import { ProjectTasks } from "@/features/workspace/ProjectTasks"
import { ProjectWebsiteChecklist } from "@/features/workspace/ProjectWebsiteChecklist"
import { ProjectWorkLogSection } from "@/features/workspace/ProjectWorkLogSection"
import {
  AnimatedMoney,
  AnimatedNumber,
} from "@/features/workspace/AnimatedNumber"
import {
  getProjectBalanceKopecks,
  getProjectPaidKopecks,
  getWorkspace,
} from "@/features/workspace/workspace.api"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import { pluralizeRu } from "@/lib/russianPlural"

const ProjectDetailsPage = () => {
  const { projectId } = Route.useParams()
  const query = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })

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
      description="Рабочая карточка: изменения, история сделанного и проверка сайта перед сдачей."
      action={
        <Button asChild variant="outline" className="rounded-xl">
          <Link to="/projects">
            <ArrowLeft data-icon="inline-start" size={16} />К проектам
          </Link>
        </Button>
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

      <ProjectEditor
        key={`${project.id}-${project.updatedAt}`}
        project={project}
      />
      <ProjectPaymentPlan
        projectId={project.id}
        stages={project.paymentStages}
      />
      <ProjectEstimate project={project} client={client} />
      <ProjectPortalControl
        projectId={project.id}
        hasActiveShare={project.portalHasActiveShare}
        expiresAt={project.portalShareExpiresAt}
      />
      <ProjectProfitability project={project} />
      <ProjectFilesSection projectId={project.id} files={project.files} />
      <ProjectTasks
        projectId={project.id}
        tasks={project.tasks}
        files={project.files}
      />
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
      <ProjectRenewals projectId={project.id} renewals={project.renewals} />
      <ProjectRegistrarCredentials projectId={project.id} />
      <ProjectWebsiteChecklist
        projectId={project.id}
        checks={project.checks}
        files={project.files}
      />
      <ProjectWorkLogSection
        projectId={project.id}
        workLogs={project.workLogs}
      />

      <ProjectContacts projectId={project.id} contacts={project.contacts} />
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/projects/$projectId")({
  component: ProjectDetailsPage,
})
