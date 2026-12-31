CREATE TYPE "workspace_additional_service_type" AS ENUM ('MODIFICATION', 'MAINTENANCE');
CREATE TYPE "workspace_service_billing_period" AS ENUM ('ONE_TIME', 'MONTHLY', 'YEARLY');

CREATE TABLE "workspace_additional_service_price_items" (
    "id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" VARCHAR(2000) NOT NULL DEFAULT '',
    "service_type" "workspace_additional_service_type" NOT NULL,
    "billing_period" "workspace_service_billing_period" NOT NULL,
    "price_kopecks" BIGINT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_additional_service_price_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "workspace_additional_service_price_items_active_service_type_position_idx"
    ON "workspace_additional_service_price_items"("active", "service_type", "position");

ALTER TABLE "workspace_project_estimate_items"
    ADD COLUMN "billing_period" "workspace_service_billing_period" NOT NULL DEFAULT 'ONE_TIME',
    ADD COLUMN "additional_service_price_item_id" UUID;

CREATE INDEX "workspace_project_estimate_items_additional_service_price_item_id_idx"
    ON "workspace_project_estimate_items"("additional_service_price_item_id");

ALTER TABLE "workspace_project_estimate_items"
    ADD CONSTRAINT "workspace_project_estimate_items_additional_service_price_item_id_fkey"
    FOREIGN KEY ("additional_service_price_item_id")
    REFERENCES "workspace_additional_service_price_items"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
