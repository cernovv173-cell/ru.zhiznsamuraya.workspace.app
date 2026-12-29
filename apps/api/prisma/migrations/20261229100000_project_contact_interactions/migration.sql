CREATE TYPE "project_contact_interaction_action" AS ENUM ('CALL', 'MESSAGE');
CREATE TYPE "project_contact_interaction_status" AS ENUM ('PLANNED', 'COMPLETED', 'CANCELLED');

CREATE TABLE "workspace_project_contact_interactions" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "project_contact_id" UUID,
    "contact_name" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "action" "project_contact_interaction_action" NOT NULL,
    "scheduled_at" TIMESTAMPTZ(3) NOT NULL,
    "topic" VARCHAR(2000) NOT NULL,
    "status" "project_contact_interaction_status" NOT NULL DEFAULT 'PLANNED',
    "outcome" VARCHAR(2000) NOT NULL DEFAULT '',
    "agreement" VARCHAR(2000) NOT NULL DEFAULT '',
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_project_contact_interactions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "wpc_interactions_project_status_scheduled_idx"
  ON "workspace_project_contact_interactions"("project_id", "status", "scheduled_at");
CREATE INDEX "workspace_project_contact_interactions_contact_idx"
  ON "workspace_project_contact_interactions"("project_contact_id");

ALTER TABLE "workspace_project_contact_interactions"
  ADD CONSTRAINT "workspace_project_contact_interactions_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "workspace_project_contact_interactions"
  ADD CONSTRAINT "workspace_project_contact_interactions_project_contact_id_fkey"
  FOREIGN KEY ("project_contact_id") REFERENCES "workspace_project_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
