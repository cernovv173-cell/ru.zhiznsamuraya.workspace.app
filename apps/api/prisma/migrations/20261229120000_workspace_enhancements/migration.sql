CREATE TYPE "workspace_admin_role" AS ENUM ('OWNER', 'EDITOR', 'FINANCE', 'VIEWER');
CREATE TYPE "project_stage_status" AS ENUM ('TODO', 'IN_PROGRESS', 'DONE');

CREATE TABLE "workspace_admin_users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "username" VARCHAR(64) NOT NULL,
    "password_salt" VARCHAR(64) NOT NULL,
    "password_hash" VARCHAR(128) NOT NULL,
    "role" "workspace_admin_role" NOT NULL DEFAULT 'VIEWER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workspace_admin_users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "workspace_admin_users_username_key" ON "workspace_admin_users"("username");
CREATE INDEX "workspace_admin_users_active_role_idx" ON "workspace_admin_users"("active", "role");

CREATE TABLE "workspace_audit_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID,
    "actor_username" VARCHAR(64) NOT NULL,
    "actor_role" "workspace_admin_role" NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "summary" VARCHAR(240) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workspace_audit_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "workspace_audit_events_project_id_created_at_idx" ON "workspace_audit_events"("project_id", "created_at");
CREATE INDEX "workspace_audit_events_created_at_idx" ON "workspace_audit_events"("created_at");

CREATE TABLE "workspace_project_stages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "status" "project_stage_status" NOT NULL DEFAULT 'TODO',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workspace_project_stages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workspace_project_stages_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "workspace_project_stages_project_id_position_key" ON "workspace_project_stages"("project_id", "position");
CREATE INDEX "workspace_project_stages_project_id_status_idx" ON "workspace_project_stages"("project_id", "status");

ALTER TABLE "workspace_project_templates" ADD COLUMN "stage_titles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
