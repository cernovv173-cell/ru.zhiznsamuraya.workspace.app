ALTER TABLE "workspace_project_files"
  ADD COLUMN "client_visible" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE "workspace_project_payment_stages" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "amount_kopecks" BIGINT NOT NULL,
  "due_at" TIMESTAMPTZ(3) NOT NULL,
  "payment_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_payment_stages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_payment_stages_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "workspace_project_payment_stages_payment_id_fkey"
    FOREIGN KEY ("payment_id") REFERENCES "workspace_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "workspace_project_payment_stages_amount_positive"
    CHECK ("amount_kopecks" > 0)
);
CREATE UNIQUE INDEX "workspace_project_payment_stages_payment_id_key"
  ON "workspace_project_payment_stages"("payment_id");
CREATE INDEX "workspace_project_payment_stages_project_due_idx"
  ON "workspace_project_payment_stages"("project_id", "due_at");

CREATE TABLE "workspace_project_estimate_items" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "amount_kopecks" BIGINT NOT NULL,
  "position" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_estimate_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_estimate_items_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "workspace_project_estimate_items_amount_positive"
    CHECK ("amount_kopecks" > 0)
);
CREATE INDEX "workspace_project_estimate_items_project_position_idx"
  ON "workspace_project_estimate_items"("project_id", "position");

CREATE TABLE "workspace_project_portal_shares" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "token_hash" VARCHAR(64),
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "revoked_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_portal_shares_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_portal_shares_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "workspace_project_portal_shares_project_id_key"
  ON "workspace_project_portal_shares"("project_id");
CREATE UNIQUE INDEX "workspace_project_portal_shares_token_hash_key"
  ON "workspace_project_portal_shares"("token_hash");
CREATE INDEX "workspace_project_portal_shares_token_hash_expires_idx"
  ON "workspace_project_portal_shares"("token_hash", "expires_at");
