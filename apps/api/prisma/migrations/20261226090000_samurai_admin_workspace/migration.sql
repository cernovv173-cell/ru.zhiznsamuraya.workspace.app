CREATE TYPE "project_status" AS ENUM ('ACCEPTED', 'REVISION', 'COMPLETED');
CREATE TYPE "payment_kind" AS ENUM ('ADVANCE', 'PARTIAL', 'FINAL');

CREATE TABLE "workspace_clients" (
  "id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "phone" VARCHAR(32) NOT NULL,
  "phone_key" VARCHAR(32) NOT NULL,
  "website" VARCHAR(255) NOT NULL DEFAULT '',
  "address" VARCHAR(500) NOT NULL DEFAULT '',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_clients_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "workspace_clients_phone_key_key" ON "workspace_clients"("phone_key");
CREATE INDEX "workspace_clients_updated_at_idx" ON "workspace_clients"("updated_at");

CREATE TABLE "workspace_projects" (
  "id" UUID NOT NULL,
  "client_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "total_kopecks" BIGINT NOT NULL,
  "status" "project_status" NOT NULL DEFAULT 'ACCEPTED',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deadline_at" TIMESTAMPTZ(3),
  "next_action" VARCHAR(500) NOT NULL DEFAULT '',
  "next_action_at" TIMESTAMPTZ(3),
  "notes" VARCHAR(5000) NOT NULL DEFAULT '',
  CONSTRAINT "workspace_projects_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_projects_total_kopecks_check" CHECK ("total_kopecks" > 0),
  CONSTRAINT "workspace_projects_fkey_client_id"
    FOREIGN KEY ("client_id") REFERENCES "workspace_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "workspace_projects_status_deadline_idx" ON "workspace_projects"("status", "deadline_at");
CREATE INDEX "workspace_projects_client_created_idx" ON "workspace_projects"("client_id", "created_at");

CREATE TABLE "workspace_payments" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "amount_kopecks" BIGINT NOT NULL,
  "kind" "payment_kind" NOT NULL,
  "paid_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note" VARCHAR(500) NOT NULL DEFAULT '',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_payments_amount_kopecks_check" CHECK ("amount_kopecks" > 0),
  CONSTRAINT "workspace_payments_fkey_project_id"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "workspace_payments_project_paid_idx" ON "workspace_payments"("project_id", "paid_at");

CREATE TABLE "workspace_expenses" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "amount_kopecks" BIGINT NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "spent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_expenses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_expenses_amount_kopecks_check" CHECK ("amount_kopecks" > 0),
  CONSTRAINT "workspace_expenses_fkey_project_id"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "workspace_expenses_project_spent_idx" ON "workspace_expenses"("project_id", "spent_at");
