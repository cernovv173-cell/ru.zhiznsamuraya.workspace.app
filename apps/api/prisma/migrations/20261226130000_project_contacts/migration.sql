CREATE TABLE "workspace_project_contacts" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "phone" VARCHAR(32) NOT NULL,
  "question" VARCHAR(2000) NOT NULL DEFAULT '',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_contacts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_contacts_fkey_project_id"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "workspace_project_contacts_project_created_idx"
  ON "workspace_project_contacts"("project_id", "created_at");
