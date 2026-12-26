CREATE TYPE "client_status" AS ENUM ('LEAD', 'ACTIVE', 'PAUSED', 'ARCHIVED');
CREATE TYPE "client_contact_preference" AS ENUM ('PHONE', 'EMAIL', 'TELEGRAM', 'WHATSAPP', 'OTHER');

ALTER TABLE "workspace_clients"
  ADD COLUMN "company" VARCHAR(160) NOT NULL DEFAULT '',
  ADD COLUMN "email" VARCHAR(254) NOT NULL DEFAULT '',
  ADD COLUMN "source" VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN "contact_preference" "client_contact_preference" NOT NULL DEFAULT 'PHONE',
  ADD COLUMN "status" "client_status" NOT NULL DEFAULT 'LEAD',
  ADD COLUMN "notes" VARCHAR(3000) NOT NULL DEFAULT '';
