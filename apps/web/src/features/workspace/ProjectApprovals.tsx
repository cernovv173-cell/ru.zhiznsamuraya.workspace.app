import { Badge } from "@/components/ui/badge"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber"
import { ApprovalShareControl } from "@/features/workspace/ApprovalShareControl"
import { ProjectFileAttachments } from "@/features/workspace/ProjectFiles"
import {
  createProjectApproval,
  deleteProjectApproval,
  formatDateTime,
  updateProjectApproval,
  type ProjectApprovalInput,
  type WorkspaceProject,
  type WorkspaceProjectApproval,
  type WorkspaceProjectApprovalStatus,
} from "@/features/workspace/workspace.api"
import {
  ProjectResourceSection,
  ResourceFormActions,
} from "@/features/workspace/ProjectResourceSection"

const statusLabels: Record<WorkspaceProjectApprovalStatus, string> = {
  DRAFT: "Черновик",
  WAITING: "Ждём ответа",
  APPROVED: "Согласовано",
  CHANGES_REQUESTED: "Нужны правки",
}
const statusValues: WorkspaceProjectApprovalStatus[] = [
  "DRAFT",
  "WAITING",
  "APPROVED",
  "CHANGES_REQUESTED",
]
type Draft = ProjectApprovalInput
const newDraft = (): Draft => ({
  title: "",
  details: "",
  status: "DRAFT",
  clientComment: "",
})
const draftFromRecord = (approval: WorkspaceProjectApproval): Draft => ({
  title: approval.title,
  details: approval.details,
  status: approval.status,
  clientComment: approval.clientComment,
})

export const ProjectApprovals = ({
  projectId,
  approvals,
  files,
}: {
  projectId: string
  approvals: WorkspaceProject["approvals"]
  files: WorkspaceProject["files"]
}) => {
  const waiting = approvals.filter((approval) => approval.status === "WAITING")
  const prefix = `approval-${projectId}`

  return (
    <ProjectResourceSection
      eyebrow="ОТВЕТ КЛИЕНТА"
      title="Согласования"
      description="Фиксируйте, что отправили на проверку и какое решение получил клиент."
      summary={
        <>
          <AnimatedNumber value={waiting.length} /> ожидают ответа
        </>
      }
      records={approvals}
      emptyMessage="Пока нечего согласовывать. Добавьте макет, структуру или материалы, отправленные клиенту."
      addLabel="Добавить"
      deleteTitle="Удалить запись согласования?"
      getRecordTitle={(approval) => approval.title}
      newDraft={newDraft}
      draftFromRecord={draftFromRecord}
      create={(draft) => createProjectApproval(projectId, draft)}
      update={(approvalId, draft) =>
        updateProjectApproval(projectId, approvalId, draft)
      }
      remove={(approvalId) => deleteProjectApproval(projectId, approvalId)}
      renderForm={({
        draft,
        setDraft,
        isPending,
        isEditing,
        onCancel,
        onSubmit,
      }) => (
        <form className="grid gap-3" onSubmit={onSubmit}>
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`${prefix}-title`}>
                Что отправили *
              </FieldLabel>
              <Input
                id={`${prefix}-title`}
                required
                maxLength={160}
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
                placeholder="Например: макет главной страницы"
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor={`${prefix}-details`}>Пояснение</FieldLabel>
              <Textarea
                id={`${prefix}-details`}
                maxLength={2000}
                rows={2}
                value={draft.details}
                onChange={(event) =>
                  setDraft({ ...draft, details: event.target.value })
                }
                placeholder="Версия, ссылка или краткий контекст"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-status`}>Статус</FieldLabel>
              <select
                id={`${prefix}-status`}
                className="form-select"
                value={draft.status}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    status: event.target
                      .value as WorkspaceProjectApprovalStatus,
                  })
                }
              >
                {statusValues.map((value) => (
                  <option key={value} value={value}>
                    {statusLabels[value]}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${prefix}-comment`}>
                Комментарий клиента
              </FieldLabel>
              <Input
                id={`${prefix}-comment`}
                maxLength={2000}
                value={draft.clientComment}
                onChange={(event) =>
                  setDraft({ ...draft, clientComment: event.target.value })
                }
                placeholder="Замечания или решение"
              />
            </Field>
          </FieldGroup>
          <p className="text-xs text-muted-foreground">
            Дату отправки и дату ответа система отметит при смене статуса.
          </p>
          <ResourceFormActions
            isPending={isPending}
            isEditing={isEditing}
            onCancel={onCancel}
          />
        </form>
      )}
      renderRecord={(approval) => (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{approval.title}</h3>
            <Badge
              variant={
                approval.status === "WAITING"
                  ? "outline"
                  : approval.status === "CHANGES_REQUESTED"
                    ? "destructive"
                    : "secondary"
              }
            >
              {statusLabels[approval.status]}
            </Badge>
          </div>
          {approval.details && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {approval.details}
            </p>
          )}
          {approval.clientComment && (
            <p className="text-sm">
              <span className="font-medium">Комментарий клиента:</span>{" "}
              {approval.clientComment}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {approval.sentAt
              ? `Отправлено ${formatDateTime(approval.sentAt)}`
              : "Ещё не отправляли"}
            {approval.respondedAt
              ? ` · Ответ ${formatDateTime(approval.respondedAt)}`
              : ""}
          </p>
          <ProjectFileAttachments
            projectId={projectId}
            files={files}
            contextType="APPROVAL"
            contextId={approval.id}
            contextTitle={approval.title}
          />
          {approval.status === "WAITING" && (
            <ApprovalShareControl
              projectId={projectId}
              approvalId={approval.id}
              hasActiveShare={approval.hasActiveShare}
              shareExpiresAt={approval.shareExpiresAt}
            />
          )}
        </div>
      )}
    />
  )
}
