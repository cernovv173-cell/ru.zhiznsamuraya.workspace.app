CREATE TABLE "workspace_order_tracking_links" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_order_tracking_links_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workspace_order_tracking_links_project_id_fkey"
        FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "workspace_order_tracking_links_token_hash_key"
    ON "workspace_order_tracking_links"("token_hash");
CREATE INDEX "workspace_order_tracking_links_project_id_expires_at_idx"
    ON "workspace_order_tracking_links"("project_id", "expires_at");
CREATE INDEX "workspace_order_tracking_links_token_hash_expires_at_idx"
    ON "workspace_order_tracking_links"("token_hash", "expires_at");
