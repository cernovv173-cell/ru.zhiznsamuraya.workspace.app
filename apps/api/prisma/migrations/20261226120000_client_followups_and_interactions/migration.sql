CREATE TYPE "client_interaction_type" AS ENUM ('CALL', 'MESSAGE', 'MEETING', 'OTHER');
CREATE TYPE "client_interaction_channel" AS ENUM ('PHONE', 'EMAIL', 'TELEGRAM', 'WHATSAPP', 'IN_PERSON', 'OTHER');

ALTER TABLE "workspace_clients"
  ADD COLUMN "next_contact_action" VARCHAR(500) NOT NULL DEFAULT '',
  ADD COLUMN "next_contact_at" TIMESTAMPTZ(3);

CREATE INDEX "workspace_clients_next_contact_at_idx"
  ON "workspace_clients"("next_contact_at");

CREATE TABLE "workspace_client_interactions" (
  "id" UUID NOT NULL,
  "client_id" UUID NOT NULL,
  "type" "client_interaction_type" NOT NULL,
  "channel" "client_interaction_channel" NOT NULL,
  "summary" VARCHAR(2000) NOT NULL,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_client_interactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_client_interactions_fkey_client_id"
    FOREIGN KEY ("client_id") REFERENCES "workspace_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "workspace_client_interactions_client_occurred_idx"
  ON "workspace_client_interactions"("client_id", "occurred_at");
