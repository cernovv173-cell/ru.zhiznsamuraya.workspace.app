CREATE TYPE "project_task_status" AS ENUM ('TODO', 'IN_PROGRESS', 'WAITING_CLIENT', 'DONE');
CREATE TYPE "project_task_priority" AS ENUM ('LOW', 'NORMAL', 'HIGH');
CREATE TYPE "project_approval_status" AS ENUM ('DRAFT', 'WAITING', 'APPROVED', 'CHANGES_REQUESTED');
CREATE TYPE "project_material_status" AS ENUM ('WAITING', 'RECEIVED');
CREATE TYPE "project_change_request_status" AS ENUM ('NEW', 'AGREED', 'DECLINED', 'COMPLETED');
CREATE TYPE "project_renewal_type" AS ENUM ('DOMAIN', 'HOSTING', 'SSL', 'OTHER');

CREATE TABLE "workspace_project_tasks" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "description" VARCHAR(2000) NOT NULL DEFAULT '',
  "status" "project_task_status" NOT NULL DEFAULT 'TODO',
  "priority" "project_task_priority" NOT NULL DEFAULT 'NORMAL',
  "due_at" TIMESTAMPTZ(3),
  "completed_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_tasks_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "workspace_project_tasks_project_status_due_idx"
  ON "workspace_project_tasks"("project_id", "status", "due_at");

CREATE TABLE "workspace_project_approvals" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "details" VARCHAR(2000) NOT NULL DEFAULT '',
  "status" "project_approval_status" NOT NULL DEFAULT 'DRAFT',
  "client_comment" VARCHAR(2000) NOT NULL DEFAULT '',
  "sent_at" TIMESTAMPTZ(3),
  "responded_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_approvals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_approvals_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "workspace_project_approvals_project_status_sent_idx"
  ON "workspace_project_approvals"("project_id", "status", "sent_at");

CREATE TABLE "workspace_project_materials" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "details" VARCHAR(2000) NOT NULL DEFAULT '',
  "status" "project_material_status" NOT NULL DEFAULT 'WAITING',
  "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "due_at" TIMESTAMPTZ(3),
  "received_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_materials_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_materials_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "workspace_project_materials_project_status_due_idx"
  ON "workspace_project_materials"("project_id", "status", "due_at");

CREATE TABLE "workspace_project_change_requests" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "description" VARCHAR(3000) NOT NULL DEFAULT '',
  "status" "project_change_request_status" NOT NULL DEFAULT 'NEW',
  "extra_cost_kopecks" BIGINT,
  "extra_days" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_change_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_change_requests_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "workspace_project_change_requests_extra_cost_nonnegative"
    CHECK ("extra_cost_kopecks" IS NULL OR "extra_cost_kopecks" >= 0),
  CONSTRAINT "workspace_project_change_requests_extra_days_nonnegative"
    CHECK ("extra_days" >= 0)
);
CREATE INDEX "workspace_project_change_requests_project_status_created_idx"
  ON "workspace_project_change_requests"("project_id", "status", "created_at");

CREATE TABLE "workspace_project_renewals" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "type" "project_renewal_type" NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "provider" VARCHAR(160) NOT NULL DEFAULT '',
  "renewal_at" TIMESTAMPTZ(3) NOT NULL,
  "amount_kopecks" BIGINT,
  "notes" VARCHAR(2000) NOT NULL DEFAULT '',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_renewals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_renewals_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "workspace_project_renewals_amount_nonnegative"
    CHECK ("amount_kopecks" IS NULL OR "amount_kopecks" >= 0)
);
CREATE INDEX "workspace_project_renewals_project_renewal_idx"
  ON "workspace_project_renewals"("project_id", "renewal_at");
