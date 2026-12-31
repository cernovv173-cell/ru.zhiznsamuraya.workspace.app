ALTER TABLE "workspace_clients"
  ADD COLUMN "assigned_to" VARCHAR(64);

CREATE INDEX "workspace_clients_assigned_to_idx"
  ON "workspace_clients"("assigned_to");

ALTER TABLE "workspace_client_interactions"
  ADD COLUMN "service_price_item_id" UUID,
  ADD COLUMN "service_title_snapshot" VARCHAR(160),
  ADD COLUMN "brief" JSONB,
  ADD COLUMN "preliminary_amount_kopecks" BIGINT,
  ADD COLUMN "preliminary_work_days" INTEGER,
  ADD COLUMN "client_mutation_id" VARCHAR(64),
  ADD CONSTRAINT "workspace_client_interactions_service_price_item_fkey"
    FOREIGN KEY ("service_price_item_id")
    REFERENCES "workspace_service_price_items"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "workspace_client_interactions_preliminary_amount_nonnegative"
    CHECK ("preliminary_amount_kopecks" IS NULL OR "preliminary_amount_kopecks" >= 0),
  ADD CONSTRAINT "workspace_client_interactions_preliminary_days_nonnegative"
    CHECK ("preliminary_work_days" IS NULL OR "preliminary_work_days" >= 0);

CREATE UNIQUE INDEX "workspace_client_interactions_client_mutation_id_key"
  ON "workspace_client_interactions"("client_mutation_id");
CREATE INDEX "workspace_client_interactions_service_price_item_id_idx"
  ON "workspace_client_interactions"("service_price_item_id");
CREATE INDEX "workspace_client_interactions_service_title_snapshot_occurred_at_idx"
  ON "workspace_client_interactions"("service_title_snapshot", "occurred_at");
