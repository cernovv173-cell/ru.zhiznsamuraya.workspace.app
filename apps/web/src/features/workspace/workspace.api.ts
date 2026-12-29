import { fetchJson } from "@/lib/fetchJson"

export type ClientStatus = "LEAD" | "ACTIVE" | "PAUSED" | "ARCHIVED"
export type ContactPreference =
  "PHONE" | "EMAIL" | "TELEGRAM" | "WHATSAPP" | "OTHER"
export type ClientInteractionType = "CALL" | "MESSAGE" | "MEETING" | "OTHER"
export type ClientInteractionChannel =
  "PHONE" | "EMAIL" | "TELEGRAM" | "WHATSAPP" | "IN_PERSON" | "OTHER"

export type WorkspaceClient = {
  id: string
  name: string
  phone: string
  company: string
  email: string
  website: string
  address: string
  source: string
  contactPreference: ContactPreference
  status: ClientStatus
  notes: string
  nextContactAction: string
  nextContactAt: string | null
  createdAt: string
  updatedAt: string
}

export type WorkspaceClientInteraction = {
  id: string
  clientId: string
  type: ClientInteractionType
  channel: ClientInteractionChannel
  summary: string
  occurredAt: string
  createdAt: string
}

export type WorkspacePayment = {
  id: string
  projectId: string
  amountKopecks: string
  kind: "ADVANCE" | "PARTIAL" | "FINAL"
  paidAt: string
  note: string
}

export type WorkspaceExpense = {
  id: string
  projectId: string
  amountKopecks: string
  title: string
  spentAt: string
}

export type WorkspaceProjectContact = {
  id: string
  projectId: string
  name: string
  phone: string
  question: string
  createdAt: string
  updatedAt: string
}

export type ProjectContactInput = Pick<
  WorkspaceProjectContact,
  "name" | "phone" | "question"
>

export type ProjectContactInteractionAction = "CALL" | "MESSAGE"
export type ProjectContactInteractionStatus =
  "PLANNED" | "COMPLETED" | "CANCELLED"

export type WorkspaceProjectContactInteraction = {
  id: string
  projectId: string
  projectContactId: string | null
  contactName: string
  phone: string
  action: ProjectContactInteractionAction
  scheduledAt: string
  topic: string
  status: ProjectContactInteractionStatus
  outcome: string
  agreement: string
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

export type NewProjectContactInteraction = {
  contactId: string | null
  action: ProjectContactInteractionAction
  scheduledAt: string
  topic: string
}

export type ProjectContactInteractionUpdate =
  | { status: "COMPLETED"; outcome: string; agreement: string }
  | { status: "CANCELLED" }

export type ProjectRegistrarCredentials = {
  login: string
  password: string
}

export type WorkspaceProjectWorkLog = {
  id: string
  projectId: string
  title: string
  description: string
  durationMinutes: number
  createdAt: string
  updatedAt: string
}

export type WorkspaceProjectCheck = {
  id: string
  projectId: string
  title: string
  completed: boolean
  position: number
  isCustom: boolean
  createdAt: string
  updatedAt: string
}

export type WorkspaceProjectTaskStatus =
  "TODO" | "IN_PROGRESS" | "WAITING_CLIENT" | "DONE"
export type WorkspaceProjectTaskPriority = "LOW" | "NORMAL" | "HIGH"
export type WorkspaceProjectTask = {
  id: string
  projectId: string
  title: string
  description: string
  status: WorkspaceProjectTaskStatus
  priority: WorkspaceProjectTaskPriority
  dueAt: string | null
  completedAt: string | null
  createdAt: string
  updatedAt: string
}
export type ProjectTaskInput = Omit<
  WorkspaceProjectTask,
  "id" | "projectId" | "completedAt" | "createdAt" | "updatedAt"
>

export type WorkspaceProjectApprovalStatus =
  "DRAFT" | "WAITING" | "APPROVED" | "CHANGES_REQUESTED"
export type WorkspaceProjectApproval = {
  id: string
  projectId: string
  title: string
  details: string
  status: WorkspaceProjectApprovalStatus
  clientComment: string
  sentAt: string | null
  respondedAt: string | null
  shareExpiresAt: string | null
  hasActiveShare: boolean
  createdAt: string
  updatedAt: string
}
export type ProjectApprovalInput = Pick<
  WorkspaceProjectApproval,
  "title" | "details" | "status" | "clientComment"
>

export type WorkspaceProjectMaterial = {
  id: string
  projectId: string
  title: string
  details: string
  status: "WAITING" | "RECEIVED"
  requestedAt: string
  dueAt: string | null
  receivedAt: string | null
  createdAt: string
  updatedAt: string
}
export type ProjectMaterialInput = Pick<
  WorkspaceProjectMaterial,
  "title" | "details" | "status" | "dueAt"
>

export type WorkspaceProjectChangeRequestStatus =
  "NEW" | "AGREED" | "DECLINED" | "COMPLETED"
export type WorkspaceProjectChangeRequest = {
  id: string
  projectId: string
  title: string
  description: string
  status: WorkspaceProjectChangeRequestStatus
  extraCostKopecks: string | null
  extraDays: number
  createdAt: string
  updatedAt: string
}
export type ProjectChangeRequestInput = Pick<
  WorkspaceProjectChangeRequest,
  "title" | "description" | "status" | "extraCostKopecks" | "extraDays"
>

export type WorkspaceProjectRenewalType = "DOMAIN" | "HOSTING" | "SSL" | "OTHER"
export type WorkspaceProjectRenewal = {
  id: string
  projectId: string
  type: WorkspaceProjectRenewalType
  title: string
  provider: string
  renewalAt: string
  amountKopecks: string | null
  notes: string
  createdAt: string
  updatedAt: string
}
export type ProjectRenewalInput = Pick<
  WorkspaceProjectRenewal,
  "type" | "title" | "provider" | "renewalAt" | "amountKopecks" | "notes"
>

export type WorkspaceProjectFileContextType =
  "PROJECT" | "TASK" | "MATERIAL" | "APPROVAL" | "CHECK"

export type WorkspaceProjectFile = {
  id: string
  projectId: string
  fileName: string
  contentType: string
  sizeBytes: string
  caption: string
  contextType: WorkspaceProjectFileContextType
  contextId: string | null
  contextTitle: string | null
  clientVisible: boolean
  createdAt: string
}

export type WorkspaceProjectTemplate = {
  id: string
  title: string
  description: string
  taskTitles: string[]
  checkTitles: string[]
  createdAt: string
  updatedAt: string
}

export type WorkspaceProjectPaymentStage = {
  id: string
  projectId: string
  title: string
  amountKopecks: string
  dueAt: string
  paymentId: string | null
  payment: { id: string; paidAt: string } | null
  createdAt: string
  updatedAt: string
}

export type WorkspaceProjectEstimateItem = {
  id: string
  projectId: string
  title: string
  amountKopecks: string
  position: number
  createdAt: string
  updatedAt: string
}

export type WorkspaceProject = {
  id: string
  clientId: string
  clientName: string
  title: string
  totalKopecks: string
  status: "ACCEPTED" | "REVISION" | "COMPLETED"
  createdAt: string
  updatedAt: string
  deadlineAt: string | null
  nextAction: string
  nextActionAt: string | null
  notes: string
  payments: WorkspacePayment[]
  expenses: WorkspaceExpense[]
  contacts: WorkspaceProjectContact[]
  workLogs: WorkspaceProjectWorkLog[]
  files: WorkspaceProjectFile[]
  checks: WorkspaceProjectCheck[]
  tasks: WorkspaceProjectTask[]
  approvals: WorkspaceProjectApproval[]
  materials: WorkspaceProjectMaterial[]
  changeRequests: WorkspaceProjectChangeRequest[]
  renewals: WorkspaceProjectRenewal[]
  paymentStages: WorkspaceProjectPaymentStage[]
  estimateItems: WorkspaceProjectEstimateItem[]
  portalHasActiveShare: boolean
  portalShareExpiresAt: string | null
}

export type WorkspaceData = {
  clients: WorkspaceClient[]
  projects: WorkspaceProject[]
}

export type ClientInput = Pick<
  WorkspaceClient,
  | "name"
  | "phone"
  | "company"
  | "email"
  | "website"
  | "address"
  | "source"
  | "contactPreference"
  | "status"
  | "notes"
  | "nextContactAction"
  | "nextContactAt"
>

export type NewClient = ClientInput

export type NewClientInteraction = {
  type: ClientInteractionType
  channel: ClientInteractionChannel
  summary: string
  occurredAt: string
}

export type NewProject = {
  clientId: string
  templateId: string | null
  title: string
  totalKopecks: string
  deadlineAt: string | null
  nextAction: string
  nextActionAt: string | null
  notes: string
}

export type NewPayment = {
  amountKopecks: string
  kind: WorkspacePayment["kind"]
  paidAt: string
  note: string
}

export type NewExpense = {
  amountKopecks: string
  title: string
  spentAt: string
}

const requireData = <T>(value: T | null): T => {
  if (value === null) throw new Error("Сервер вернул пустой ответ.")
  return value
}

export const getWorkspace = async () =>
  requireData(await fetchJson<WorkspaceData>("/api/workspace"))

export const createClient = (input: NewClient) =>
  fetchJson<{ client: WorkspaceClient }>("/api/workspace/clients", {
    method: "POST",
    body: input,
  })

export const updateClient = (clientId: string, input: ClientInput) =>
  fetchJson<{ client: WorkspaceClient }>(`/api/workspace/clients/${clientId}`, {
    method: "PATCH",
    body: input,
  })

export const deleteClient = async (clientId: string, confirmName: string) => {
  await fetchJson<null>(`/api/workspace/clients/${clientId}`, {
    method: "DELETE",
    body: { confirmName },
  })
}

export const getClientInteractions = async (clientId: string) =>
  requireData(
    await fetchJson<{ interactions: WorkspaceClientInteraction[] }>(
      `/api/workspace/clients/${clientId}/interactions`
    )
  )

export const createClientInteraction = (
  clientId: string,
  input: NewClientInteraction
) =>
  fetchJson<{ interaction: WorkspaceClientInteraction }>(
    `/api/workspace/clients/${clientId}/interactions`,
    { method: "POST", body: input }
  )

export const createProject = (input: NewProject) =>
  fetchJson<{ project: WorkspaceProject }>("/api/workspace/projects", {
    method: "POST",
    body: input,
  })

export const getProjectTemplates = async () =>
  requireData(
    await fetchJson<{ templates: WorkspaceProjectTemplate[] }>(
      "/api/workspace/templates"
    )
  )

export type ProjectTemplateInput = Pick<
  WorkspaceProjectTemplate,
  "title" | "description" | "taskTitles" | "checkTitles"
>

export const createProjectTemplate = (input: ProjectTemplateInput) =>
  fetchJson<{ template: WorkspaceProjectTemplate }>(
    "/api/workspace/templates",
    {
      method: "POST",
      body: input,
    }
  )

export const updateProjectTemplate = (
  templateId: string,
  input: Partial<ProjectTemplateInput>
) =>
  fetchJson<{ template: WorkspaceProjectTemplate }>(
    `/api/workspace/templates/${templateId}`,
    { method: "PATCH", body: input }
  )

export const deleteProjectTemplate = async (templateId: string) => {
  await fetchJson<null>(`/api/workspace/templates/${templateId}`, {
    method: "DELETE",
  })
}

const projectFileMimeByExtension: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}

export const uploadProjectFile = async (
  projectId: string,
  file: File,
  caption: string,
  contextType: WorkspaceProjectFileContextType,
  contextId: string | null
) => {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? ""
  const contentType = projectFileMimeByExtension[extension]
  if (!contentType) throw new Error("Этот тип файла не поддерживается.")
  const response = await fetch(`/api/workspace/projects/${projectId}/files`, {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Project-File-Name": encodeURIComponent(file.name),
      "X-Project-File-Content-Type": encodeURIComponent(contentType),
      "X-Project-File-Caption": encodeURIComponent(caption),
      "X-Project-File-Context-Type": contextType,
      ...(contextId ? { "X-Project-File-Context-Id": contextId } : {}),
      "X-Project-Upload-Id": crypto.randomUUID(),
    },
    body: file,
  })
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null)
    const message =
      payload &&
      typeof payload === "object" &&
      "message" in payload &&
      typeof payload.message === "string"
        ? payload.message
        : "Не удалось загрузить файл."
    throw new Error(message)
  }
  return (await response.json()) as { file: WorkspaceProjectFile }
}

export const deleteProjectFile = async (projectId: string, fileId: string) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/files/${fileId}`,
    { method: "DELETE" }
  )
}

export const setProjectFileClientVisible = (
  projectId: string,
  fileId: string,
  clientVisible: boolean
) =>
  fetchJson<{ file: WorkspaceProjectFile }>(
    `/api/workspace/projects/${projectId}/files/${fileId}/visibility`,
    { method: "PATCH", body: { clientVisible } }
  )

export const updateProject = (
  projectId: string,
  input: Partial<
    Pick<
      WorkspaceProject,
      | "title"
      | "status"
      | "nextAction"
      | "nextActionAt"
      | "deadlineAt"
      | "notes"
    >
  >
) =>
  fetchJson<{ project: Partial<WorkspaceProject> }>(
    `/api/workspace/projects/${projectId}`,
    {
      method: "PATCH",
      body: input,
    }
  )

export const deleteProject = async (projectId: string, confirmName: string) =>
  requireData(
    await fetchJson<{ deleted: true; storageCleanupFailed: number }>(
      `/api/workspace/projects/${projectId}`,
      { method: "DELETE", body: { confirmName } }
    )
  )

export type ProjectWorkLogInput = Pick<
  WorkspaceProjectWorkLog,
  "title" | "description" | "durationMinutes"
>

export const createProjectWorkLog = (
  projectId: string,
  input: ProjectWorkLogInput
) =>
  fetchJson<{ workLog: WorkspaceProjectWorkLog }>(
    `/api/workspace/projects/${projectId}/work-logs`,
    { method: "POST", body: input }
  )

export const updateProjectWorkLog = (
  projectId: string,
  workLogId: string,
  input: ProjectWorkLogInput
) =>
  fetchJson<{ workLog: WorkspaceProjectWorkLog }>(
    `/api/workspace/projects/${projectId}/work-logs/${workLogId}`,
    { method: "PATCH", body: input }
  )

export const deleteProjectWorkLog = async (
  projectId: string,
  workLogId: string
) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/work-logs/${workLogId}`,
    { method: "DELETE" }
  )
}

export const createProjectCheck = (projectId: string, title: string) =>
  fetchJson<{ check: WorkspaceProjectCheck }>(
    `/api/workspace/projects/${projectId}/checks`,
    { method: "POST", body: { title } }
  )

export const updateProjectCheck = (
  projectId: string,
  checkId: string,
  completed: boolean
) =>
  fetchJson<{ check: WorkspaceProjectCheck }>(
    `/api/workspace/projects/${projectId}/checks/${checkId}`,
    { method: "PATCH", body: { completed } }
  )

export const deleteProjectCheck = async (
  projectId: string,
  checkId: string
) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/checks/${checkId}`,
    { method: "DELETE" }
  )
}

export const createProjectTask = (projectId: string, input: ProjectTaskInput) =>
  fetchJson<{ task: WorkspaceProjectTask }>(
    `/api/workspace/projects/${projectId}/tasks`,
    { method: "POST", body: input }
  )

export const updateProjectTask = (
  projectId: string,
  taskId: string,
  input: Partial<ProjectTaskInput>
) =>
  fetchJson<{ task: WorkspaceProjectTask }>(
    `/api/workspace/projects/${projectId}/tasks/${taskId}`,
    { method: "PATCH", body: input }
  )

export const deleteProjectTask = async (projectId: string, taskId: string) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/tasks/${taskId}`,
    { method: "DELETE" }
  )
}

export const createProjectApproval = (
  projectId: string,
  input: ProjectApprovalInput
) =>
  fetchJson<{ approval: WorkspaceProjectApproval }>(
    `/api/workspace/projects/${projectId}/approvals`,
    { method: "POST", body: input }
  )

export const updateProjectApproval = (
  projectId: string,
  approvalId: string,
  input: Partial<ProjectApprovalInput>
) =>
  fetchJson<{ approval: WorkspaceProjectApproval }>(
    `/api/workspace/projects/${projectId}/approvals/${approvalId}`,
    { method: "PATCH", body: input }
  )

export const deleteProjectApproval = async (
  projectId: string,
  approvalId: string
) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/approvals/${approvalId}`,
    { method: "DELETE" }
  )
}

export const createApprovalShare = async (
  projectId: string,
  approvalId: string,
  expiresInDays: number
) =>
  requireData(
    await fetchJson<{ token: string; expiresAt: string }>(
      `/api/workspace/projects/${projectId}/approvals/${approvalId}/share`,
      { method: "POST", body: { expiresInDays } }
    )
  )

export const revokeApprovalShare = async (
  projectId: string,
  approvalId: string
) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/approvals/${approvalId}/share`,
    { method: "DELETE" }
  )
}

export type PublicApprovalDetails = {
  title: string
  details: string
  projectTitle: string
  expiresAt: string
}

export const getPublicApproval = (token: string) =>
  fetchJson<{ approval: PublicApprovalDetails }>(
    "/api/public/approvals/lookup",
    {
      method: "POST",
      body: { token },
    }
  )

export const submitPublicApproval = (
  token: string,
  decision: "APPROVED" | "CHANGES_REQUESTED",
  comment: string
) =>
  fetchJson<{ submitted: true }>("/api/public/approvals/respond", {
    method: "POST",
    body: { token, decision, comment },
  })

export const createProjectMaterial = (
  projectId: string,
  input: ProjectMaterialInput
) =>
  fetchJson<{ material: WorkspaceProjectMaterial }>(
    `/api/workspace/projects/${projectId}/materials`,
    { method: "POST", body: input }
  )

export const updateProjectMaterial = (
  projectId: string,
  materialId: string,
  input: Partial<ProjectMaterialInput>
) =>
  fetchJson<{ material: WorkspaceProjectMaterial }>(
    `/api/workspace/projects/${projectId}/materials/${materialId}`,
    { method: "PATCH", body: input }
  )

export const deleteProjectMaterial = async (
  projectId: string,
  materialId: string
) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/materials/${materialId}`,
    { method: "DELETE" }
  )
}

export const createProjectChangeRequest = (
  projectId: string,
  input: ProjectChangeRequestInput
) =>
  fetchJson<{ changeRequest: WorkspaceProjectChangeRequest }>(
    `/api/workspace/projects/${projectId}/change-requests`,
    { method: "POST", body: input }
  )

export const updateProjectChangeRequest = (
  projectId: string,
  changeRequestId: string,
  input: Partial<ProjectChangeRequestInput>
) =>
  fetchJson<{ changeRequest: WorkspaceProjectChangeRequest }>(
    `/api/workspace/projects/${projectId}/change-requests/${changeRequestId}`,
    { method: "PATCH", body: input }
  )

export const deleteProjectChangeRequest = async (
  projectId: string,
  changeRequestId: string
) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/change-requests/${changeRequestId}`,
    { method: "DELETE" }
  )
}

export const createProjectRenewal = (
  projectId: string,
  input: ProjectRenewalInput
) =>
  fetchJson<{ renewal: WorkspaceProjectRenewal }>(
    `/api/workspace/projects/${projectId}/renewals`,
    { method: "POST", body: input }
  )

export const updateProjectRenewal = (
  projectId: string,
  renewalId: string,
  input: Partial<ProjectRenewalInput>
) =>
  fetchJson<{ renewal: WorkspaceProjectRenewal }>(
    `/api/workspace/projects/${projectId}/renewals/${renewalId}`,
    { method: "PATCH", body: input }
  )

export const deleteProjectRenewal = async (
  projectId: string,
  renewalId: string
) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/renewals/${renewalId}`,
    { method: "DELETE" }
  )
}

export const getProjectRegistrarCredentials = async (
  projectId: string,
  signal?: AbortSignal
) =>
  requireData(
    await fetchJson<{
      credentials: ProjectRegistrarCredentials | null
    }>(`/api/workspace/projects/${projectId}/regru-credentials`, { signal })
  )

export const saveProjectRegistrarCredentials = (
  projectId: string,
  input: ProjectRegistrarCredentials
) =>
  fetchJson<{ saved: true; updatedAt: string }>(
    `/api/workspace/projects/${projectId}/regru-credentials`,
    { method: "PATCH", body: input }
  )

export const getProjectNicRuCredentials = async (
  projectId: string,
  signal?: AbortSignal
) =>
  requireData(
    await fetchJson<{
      credentials: ProjectRegistrarCredentials | null
    }>(`/api/workspace/projects/${projectId}/nicru-credentials`, { signal })
  )

export const saveProjectNicRuCredentials = (
  projectId: string,
  input: ProjectRegistrarCredentials
) =>
  fetchJson<{ saved: true; updatedAt: string }>(
    `/api/workspace/projects/${projectId}/nicru-credentials`,
    { method: "PATCH", body: input }
  )

export const createProjectContact = (
  projectId: string,
  input: ProjectContactInput
) =>
  fetchJson<{ contact: WorkspaceProjectContact }>(
    `/api/workspace/projects/${projectId}/contacts`,
    { method: "POST", body: input }
  )

export const updateProjectContact = (
  projectId: string,
  contactId: string,
  input: ProjectContactInput
) =>
  fetchJson<{ contact: WorkspaceProjectContact }>(
    `/api/workspace/projects/${projectId}/contacts/${contactId}`,
    { method: "PATCH", body: input }
  )

export const deleteProjectContact = async (
  projectId: string,
  contactId: string
) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/contacts/${contactId}`,
    { method: "DELETE" }
  )
}

export const getProjectContactInteractions = (
  projectId: string,
  signal?: AbortSignal
) =>
  fetchJson<{ interactions: WorkspaceProjectContactInteraction[] }>(
    `/api/workspace/projects/${projectId}/contact-interactions`,
    { signal }
  )

export const createProjectContactInteraction = (
  projectId: string,
  input: NewProjectContactInteraction
) =>
  fetchJson<{ interaction: WorkspaceProjectContactInteraction }>(
    `/api/workspace/projects/${projectId}/contact-interactions`,
    { method: "POST", body: input }
  )

export const updateProjectContactInteraction = (
  projectId: string,
  interactionId: string,
  input: ProjectContactInteractionUpdate
) =>
  fetchJson<{ interaction: WorkspaceProjectContactInteraction }>(
    `/api/workspace/projects/${projectId}/contact-interactions/${interactionId}`,
    { method: "PATCH", body: input }
  )

export type ProjectPaymentStageInput = Pick<
  WorkspaceProjectPaymentStage,
  "title" | "amountKopecks" | "dueAt"
>

export const createPaymentStage = (
  projectId: string,
  input: ProjectPaymentStageInput
) =>
  fetchJson<{ paymentStage: WorkspaceProjectPaymentStage }>(
    `/api/workspace/projects/${projectId}/payment-stages`,
    { method: "POST", body: input }
  )

export const updatePaymentStage = (
  projectId: string,
  stageId: string,
  input: Partial<ProjectPaymentStageInput>
) =>
  fetchJson<{ paymentStage: WorkspaceProjectPaymentStage }>(
    `/api/workspace/projects/${projectId}/payment-stages/${stageId}`,
    { method: "PATCH", body: input }
  )

export const deletePaymentStage = async (
  projectId: string,
  stageId: string
) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/payment-stages/${stageId}`,
    { method: "DELETE" }
  )
}

export const receivePaymentStage = (
  projectId: string,
  stageId: string,
  paidAt: string
) =>
  fetchJson<{ paymentStage: WorkspaceProjectPaymentStage }>(
    `/api/workspace/projects/${projectId}/payment-stages/${stageId}/receive`,
    { method: "POST", body: { paidAt } }
  )

export type EstimateItemInput = Pick<
  WorkspaceProjectEstimateItem,
  "title" | "amountKopecks"
>

export const createEstimateItem = (
  projectId: string,
  input: EstimateItemInput
) =>
  fetchJson<{ estimateItem: WorkspaceProjectEstimateItem }>(
    `/api/workspace/projects/${projectId}/estimate-items`,
    { method: "POST", body: input }
  )

export const updateEstimateItem = (
  projectId: string,
  itemId: string,
  input: Partial<EstimateItemInput>
) =>
  fetchJson<{ estimateItem: WorkspaceProjectEstimateItem }>(
    `/api/workspace/projects/${projectId}/estimate-items/${itemId}`,
    { method: "PATCH", body: input }
  )

export const deleteEstimateItem = async (projectId: string, itemId: string) => {
  await fetchJson<null>(
    `/api/workspace/projects/${projectId}/estimate-items/${itemId}`,
    { method: "DELETE" }
  )
}

export const createProjectPortal = async (
  projectId: string,
  expiresInDays: number
) =>
  requireData(
    await fetchJson<{ token: string; expiresAt: string }>(
      `/api/workspace/projects/${projectId}/portal`,
      { method: "POST", body: { expiresInDays } }
    )
  )

export const revokeProjectPortal = async (projectId: string) => {
  await fetchJson<null>(`/api/workspace/projects/${projectId}/portal`, {
    method: "DELETE",
  })
}

export type PublicProjectPortal = {
  title: string
  status: WorkspaceProject["status"]
  deadlineAt: string | null
  nextAction: string
  nextActionAt: string | null
  files: Array<
    Pick<
      WorkspaceProjectFile,
      "id" | "fileName" | "contentType" | "sizeBytes" | "createdAt"
    >
  >
}

export const getPublicProjectPortal = async (
  token: string,
  signal?: AbortSignal
) =>
  requireData(
    await fetchJson<{ project: PublicProjectPortal; expiresAt: string }>(
      "/api/public/portals/lookup",
      { method: "POST", body: { token }, signal }
    )
  )

export const downloadPublicPortalFile = (token: string, fileId: string) =>
  fetch("/api/public/portals/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, fileId }),
  })

export const createPayment = (projectId: string, input: NewPayment) =>
  fetchJson<{ payment: WorkspacePayment }>(
    `/api/workspace/projects/${projectId}/payments`,
    {
      method: "POST",
      body: input,
    }
  )

export const createExpense = (projectId: string, input: NewExpense) =>
  fetchJson<{ expense: WorkspaceExpense }>(
    `/api/workspace/projects/${projectId}/expenses`,
    {
      method: "POST",
      body: input,
    }
  )

export const rublesToKopecks = (value: string) => {
  const normalized = value.trim().replace(",", ".")
  if (!/^\d+(?:\.\d{1,2})?$/u.test(normalized)) return null
  const [rubles = "0", kopecks = ""] = normalized.split(".")
  const amount = BigInt(rubles) * 100n + BigInt(kopecks.padEnd(2, "0"))
  return amount > 0n && amount.toString().length <= 16
    ? amount.toString()
    : null
}

export const rublesToOptionalKopecks = (
  value: string
): string | null | undefined => {
  const normalized = value.trim().replace(",", ".")
  if (!normalized) return null
  if (!/^\d+(?:\.\d{1,2})?$/u.test(normalized)) return undefined
  const [rubles = "0", kopecks = ""] = normalized.split(".")
  const amount = BigInt(rubles) * 100n + BigInt(kopecks.padEnd(2, "0"))
  return amount.toString().length <= 16 ? amount.toString() : undefined
}

export const formatMoney = (kopecks: string | bigint) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(kopecks) / 100)

export const formatDate = (value: string | null | undefined) => {
  if (!value) return "Без срока"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Без срока"
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date)
}

export const getClientFollowUpStatus = (value: string | null | undefined) => {
  if (!value) return null
  const dueAt = new Date(value)
  if (Number.isNaN(dueAt.getTime())) return null

  const now = new Date()
  if (dueAt.getTime() < now.getTime()) return "OVERDUE" as const
  if (
    dueAt.getFullYear() === now.getFullYear() &&
    dueAt.getMonth() === now.getMonth() &&
    dueAt.getDate() === now.getDate()
  ) {
    return "TODAY" as const
  }
  return "UPCOMING" as const
}

export const formatDateTime = (value: string | null | undefined) => {
  if (!value) return "Не назначено"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Не назначено"
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

export const toDateInputValue = (value: string | null | undefined) => {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10)
}

export const toDateTimeLocalValue = (value: string | null | undefined) => {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16)
}

export const fromDateInputValue = (value: string) =>
  value ? new Date(`${value}T12:00:00`).toISOString() : null

export const fromDateTimeLocalValue = (value: string) =>
  value ? new Date(value).toISOString() : null

export const getProjectPaidKopecks = (project: WorkspaceProject) =>
  project.payments.reduce(
    (sum, payment) => sum + BigInt(payment.amountKopecks),
    0n
  )

export const getProjectBalanceKopecks = (project: WorkspaceProject) =>
  BigInt(project.totalKopecks) - getProjectPaidKopecks(project)
