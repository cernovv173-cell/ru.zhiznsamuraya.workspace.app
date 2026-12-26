export type ClientStatus = "LEAD" | "ACTIVE" | "PAUSED" | "ARCHIVED";
export type WorkspaceClient = {
  id: string;
  name: string;
  phone: string;
  company: string;
  email: string;
  website: string;
  status: ClientStatus;
  nextContactAction: string;
  nextContactAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceTaskStatus = "TODO" | "IN_PROGRESS" | "WAITING_CLIENT" | "DONE";
export type WorkspaceTask = {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: WorkspaceTaskStatus;
  priority: "LOW" | "NORMAL" | "HIGH";
  dueAt: string | null;
  completedAt: string | null;
};

export type WorkspaceCheck = {
  id: string;
  projectId: string;
  title: string;
  completed: boolean;
  position: number;
};

export type WorkspaceProject = {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  totalKopecks: string;
  status: "ACCEPTED" | "REVISION" | "COMPLETED";
  createdAt: string;
  deadlineAt: string | null;
  nextAction: string;
  nextActionAt: string | null;
  notes: string;
  payments: { id: string; amountKopecks: string; paidAt: string; note: string }[];
  expenses: { id: string; amountKopecks: string; spentAt: string; title: string }[];
  workLogs: { id: string; durationMinutes: number; title: string; createdAt: string }[];
  tasks: WorkspaceTask[];
  checks: WorkspaceCheck[];
  approvals: { id: string; title: string; status: string; shareExpiresAt: string | null }[];
  materials: { id: string; title: string; status: string; dueAt: string | null }[];
  renewals: { id: string; title: string; renewalAt: string; type: string }[];
  files: { id: string; fileName: string; sizeBytes: string; contextTitle: string | null }[];
};

export type WorkspaceData = {
  clients: WorkspaceClient[];
  projects: WorkspaceProject[];
};

export type ProjectTemplate = {
  id: string;
  title: string;
  description: string;
  taskTitles: string[];
  checkTitles: string[];
};
