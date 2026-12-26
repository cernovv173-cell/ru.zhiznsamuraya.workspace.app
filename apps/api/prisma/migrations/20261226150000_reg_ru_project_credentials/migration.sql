CREATE TABLE "workspace_project_registrar_credentials" (
  "project_id" UUID NOT NULL,
  "encrypted_payload" TEXT NOT NULL,
  "iv" VARCHAR(32) NOT NULL,
  "auth_tag" VARCHAR(32) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_registrar_credentials_pkey" PRIMARY KEY ("project_id"),
  CONSTRAINT "workspace_project_registrar_credentials_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
